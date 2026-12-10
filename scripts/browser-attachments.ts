import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, resolve, sep } from "node:path";
import { type BrowserContext, chromium } from "playwright-core";
import type {
  Attachment,
  EngineRun,
} from "../src/features/task-processing/engine-types.ts";
import type { TaskType } from "../src/features/task-processing/settings.ts";

interface File {
  id: string;
  name: string;
  body: Buffer;
  headers?: Record<string, string>;
  aliases?: Attachment[];
  key?: string;
}
interface Task {
  id: string;
  type: TaskType;
  files: File[];
  failure?:
    | "metadata"
    | "metadata-after-save"
    | "read"
    | "download"
    | "http401"
    | "stop"
    | "session"
    | "deny";
  statusReply?: { status?: number; contentType: string; body: string | Buffer };
  readReply?: { status?: number; contentType: string; body: string | Buffer };
  fetched: Set<string>;
  downloaded: boolean;
  read: boolean;
  readConfirmed: boolean;
  readRequested: boolean;
  readPolls: number;
  confirmReadAfterPolls?: number;
}
const types: TaskType[] = [
  "AdminDocReview",
  "ExamineDoc",
  "IntDocExamine",
  "OutDocExamine",
];
const hash = (body: Buffer) => createHash("sha256").update(body).digest("hex");
const file = (
  id: string,
  name: string,
  body: string | Buffer,
  mime = "application/octet-stream",
): File => ({
  id,
  name,
  body: Buffer.from(body),
  headers: { "content-type": mime },
});
const makeTask = (
  id: string,
  type: TaskType,
  files: File[],
  failure?: Task["failure"],
): Task => ({
  id,
  type,
  files,
  failure,
  fetched: new Set(),
  downloaded: false,
  read: false,
  readConfirmed: false,
  readRequested: false,
  readPolls: 0,
});
const statusPath = (task: Task) =>
  ({
    AdminDocReview: `/api/order/public/v1/tasks/exec/review/${task.id}`,
    ExamineDoc: `/api/karg/public/v1/incoming/tasks/exec/${task.id}/readTaskInfo`,
    IntDocExamine: `/api/internal/public/v1/tasks/acquaintce/${task.id}`,
    OutDocExamine: `/api/outgoing/public/v1/tasks/acquaintance/${task.id}`,
  })[task.type];
const attachmentPath = (task: Task) =>
  ({
    AdminDocReview: `/api/order/public/v1/primary/${task.id}/attachmentFiles`,
    ExamineDoc: `/api/karg/public/v1/incoming/documents/${task.id}/attachmentFiles`,
    IntDocExamine: `/api/internal/public/v1/documents/${task.id}/attachmentFiles`,
    OutDocExamine: `/api/outgoing/public/v1/documents/${task.id}/attachmentFiles`,
  })[task.type];
const readPath = (task: Task) =>
  task.type === "AdminDocReview"
    ? `/api/order/public/v1/tasks/review/complete/${task.id}`
    : statusPath(task).replace(/\/readTaskInfo$/, "") + "/markAsRead";
const xhtml = (heading: string, body: string) =>
  `<x:html xmlns:x="http://www.w3.org/1999/xhtml"><x:head><x:title>${heading}</x:title></x:head><x:body>${body}</x:body></x:html>`;

async function main() {
  const scratchRoot = resolve(".migration");
  mkdirSync(scratchRoot, { recursive: true });
  const scratch = mkdtempSync(resolve(scratchRoot, "attachments-browser-"));
  const profile = resolve(scratch, "profile");
  const downloads = resolve(scratch, "downloads");
  const extension = resolve(scratch, "extension");
  mkdirSync(resolve(profile, "Default"), { recursive: true });
  mkdirSync(downloads);
  cpSync(resolve(".output/chrome-mv3"), extension, { recursive: true });
  const manifest = JSON.parse(
    readFileSync(resolve(extension, "manifest.json"), "utf8"),
  );
  assert.equal(manifest.host_permissions, undefined);
  // Test-only grant substitutes for Playwright's unavailable toolbar gesture.
  manifest.host_permissions = ["https://avis2.taxes.gov.az/*"];
  writeFileSync(resolve(extension, "manifest.json"), JSON.stringify(manifest));
  writeFileSync(
    resolve(profile, "Default/Preferences"),
    JSON.stringify({
      download: { default_directory: downloads, prompt_for_download: false },
    }),
  );
  let context: BrowserContext | undefined;
  try {
    context = await chromium.launchPersistentContext(profile, {
      executablePath:
        process.env.AVIS_CHROMIUM_EXECUTABLE ?? chromium.executablePath(),
      channel: "chromium",
      headless: true,
      acceptDownloads: true,
      downloadsPath: downloads,
      serviceWorkers: "allow",
      args: [
        "--disable-extensions-except=" + extension,
        "--load-extension=" + extension,
      ],
    });
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker"));
    const portal = await context.newPage();
    const panel = await context.newPage();
    const cdp = await context.newCDPSession(portal);
    await cdp.send("Browser.setDownloadBehavior", { behavior: "default" });
    const native = () => worker.evaluate(() => chrome.downloads.search({}));
    let tasks: Task[] = [];
    let previous: Task | undefined;
    let removeFilenameOverride: (() => Promise<void>) | undefined;
    let completedBeforeRun = 0;
    let mutations = 0;
    const events: string[] = [];
    const unexpected: string[] = [];
    const evidence: unknown[] = [];
    let interruptedFileReached = false;
    await context.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.protocol === "chrome-extension:") return route.continue();
      if (url.origin !== "https://avis2.taxes.gov.az") {
        unexpected.push("external request");
        return route.abort();
      }
      if (url.pathname === "/member/tasks")
        return route.fulfill({
          contentType: "text/html",
          body: '<table data-testid="task-table"><tbody></tbody></table>',
        });
      if (url.pathname === "/favicon.ico")
        return route.fulfill({ status: 204 });
      const task = tasks.find(
        (t) =>
          url.pathname.split("/").includes(t.id) ||
          request.headers()["x-task-id"] === t.id,
      );
      assert(task, "Unexpected fixture resource");
      if (previous && previous !== task) await removeFilenameOverride?.();
      if (previous && previous !== task && previous.read)
        assert(
          previous.readConfirmed,
          "Next task began before read confirmation",
        );
      if (previous?.failure === "deny" && previous !== task)
        await cdp.send("Browser.setDownloadBehavior", { behavior: "default" });
      if (previous !== task)
        completedBeforeRun = (await native()).filter(
          (d) => d.state === "complete",
        ).length;
      previous = task;
      const path = url.pathname;
      const json = (data: unknown) =>
        route.fulfill({
          contentType: "application/json",
          body: JSON.stringify(data),
        });
      events.push(`${task.id}:${request.method()}:${path.split("/").at(-1)}`);
      if (path === `/api/task-management/public/v1/task/${task.id}`) {
        if (task.read) task.readConfirmed = true;
        return json({
          task: {
            taskNumber: task.id,
            status: task.read ? "READ" : "NEW",
            isNew: !task.read,
            lastAction: { code: task.read ? "READ" : "CREATED" },
          },
        });
      }
      if (path.endsWith("/actions"))
        return json({ reviewComplete: true, examine: true, read: true });
      if (path === statusPath(task)) {
        if (task.statusReply) return route.fulfill(task.statusReply);
        if (task.readRequested && task.confirmReadAfterPolls !== undefined) {
          task.read = ++task.readPolls >= task.confirmReadAfterPolls;
          events.push(
            `${task.id}:${task.read ? "read-confirmed" : "read-pending"}`,
          );
        }
        if (task.read) task.readConfirmed = true;
        const done = task.failure === "download" ? false : task.downloaded;
        return json({
          ...(task.type === "OutDocExamine"
            ? { isDownloaded: done }
            : { downloaded: done }),
          isRead: task.read,
          familiarized: task.read,
          task: { status: task.read ? "READ" : "NEW" },
        });
      }
      if (path === attachmentPath(task)) {
        const attachments = task.files.flatMap(
          (f, i) =>
            f.aliases ?? [
              {
                fileId: f.id,
                name: f.name,
                main: i === 0,
                attachmentType: i === 0 ? "MAIN_SIGN" : "EXTRA",
              },
            ],
        );
        const changed =
          (task.failure === "metadata" && task.fetched.size > 0) ||
          (task.failure === "metadata-after-save" &&
            (await native()).filter((d) => d.state === "complete").length >
              completedBeforeRun);
        const data = attachments.map((a) =>
          changed ? { ...a, fileHash: "changed-after-file-fetch" } : a,
        );
        return json(
          task.type === "AdminDocReview" ? data : { attachmentFiles: data },
        );
      }
      if (path === "/api/file-storage/public/v2/file") {
        const f = task.files.find(
          (f) => f.id === url.searchParams.get("fileId"),
        );
        assert(f);
        task.fetched.add(f.id);
        if (task.failure === "http401") return route.fulfill({ status: 401 });
        if (task.failure === "stop" || task.failure === "session") {
          interruptedFileReached = true;
          // No response is released: interruption must beat the HTTP timeout.
          return;
        }
        if (task.failure === "deny")
          await cdp.send("Browser.setDownloadBehavior", { behavior: "deny" });
        if (
          task.type !== "AdminDocReview" &&
          task.fetched.size === task.files.length
        )
          task.downloaded = true;
        return route.fulfill({ status: 200, headers: f.headers, body: f.body });
      }
      if (
        path === `/api/order/public/v1/tasks/review/downloaded/${task.id}` ||
        path === readPath(task)
      ) {
        mutations++;
        assert.equal(
          task.fetched.size,
          task.files.length,
          "Mutation before every attachment was fetched",
        );
        const completed = (await native()).filter(
          (d) => d.state === "complete",
        );
        assert(
          completed.length >= completedBeforeRun + task.files.length,
          "Mutation before native download completion",
        );
        events.push(`${task.id}:native-complete-before-mutation`);
        if (path === readPath(task)) {
          assert(task.downloaded);
          task.readRequested = true;
          if (task.readReply) return route.fulfill(task.readReply);
          if (
            task.failure !== "read" &&
            task.confirmReadAfterPolls === undefined
          )
            task.read = true;
        } else task.downloaded = true;
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: "{}",
        });
      }
      unexpected.push("unmodeled route");
      return route.fulfill({ status: 500 });
    });
    await portal.goto("https://avis2.taxes.gov.az/member/tasks");
    await panel.goto(
      `chrome-extension://${new URL(worker.url()).host}/popup.html`,
    );
    const targetTabId = await worker.evaluate(
      async () =>
        (await chrome.tabs.query({})).find(
          (t) => t.url === "https://avis2.taxes.gov.az/member/tasks",
        )!.id!,
    );
    const settings = {
      taskTypes: types,
      allTasks: true,
      maxTasks: 1,
      intervalSeconds: 0.1,
    };
    const run = async (label: string, selected: Task[], expected: string[]) => {
      tasks = selected;
      previous = undefined;
      mutations = 0;
      events.length = 0;
      interruptedFileReached = false;
      completedBeforeRun = (await native()).filter(
        (d) => d.state === "complete",
      ).length;
      await cdp.send("Browser.setDownloadBehavior", { behavior: "default" });
      await portal.evaluate(
        (rows) => {
          window.__AVIS_V11_RUN__ = undefined;
          localStorage.setItem("aztax-jwt", "eyJ0ZXN0.eyJ0ZXN0.c2lnbmF0dXJl");
          document.querySelector("tbody")!.innerHTML = rows;
        },
        tasks
          .map(
            (t) =>
              `<tr data-row-key="${t.type}#${t.id}#${t.id}#NEW"><td>Local fixture</td></tr>`,
          )
          .join(""),
      );
      const launch = await panel.evaluate(
        ({ targetTabId, settings }) =>
          chrome.runtime.sendMessage({
            type: "portal/start",
            targetTabId,
            settings,
          }),
        { targetTabId, settings },
      );
      assert.equal(launch.ok, true);
      const interruption = tasks[0]?.failure;
      if (interruption === "stop" || interruption === "session") {
        for (let i = 0; i < 50 && !interruptedFileReached; i++)
          await new Promise((resolve) => setTimeout(resolve, 50));
        assert(interruptedFileReached);
        if (interruption === "stop") {
          const stopReply = await panel.evaluate(async (targetTabId) => {
            const status = (await chrome.runtime.sendMessage({
              type: "portal/status",
              targetTabId,
            })) as {
              ok?: boolean;
              data?: { documentKey?: string; runKey?: string };
            };
            if (
              status.ok !== true ||
              typeof status.data?.documentKey !== "string" ||
              typeof status.data?.runKey !== "string"
            )
              throw new Error("Portal stop identikliyi təsdiqlənmədi.");
            return chrome.runtime.sendMessage({
              type: "portal/stop",
              targetTabId,
              documentKey: status.data.documentKey,
              runKey: status.data.runKey,
            });
          }, targetTabId);
          assert((stopReply as { ok?: boolean }).ok === true);
        } else
          await portal.evaluate(() => localStorage.removeItem("aztax-jwt"));
      }
      await portal.waitForFunction(
        () =>
          window.__AVIS_EXTENSION_RUNNING__ === false &&
          !!window.__AVIS_V11_RUN__,
        undefined,
        {
          timeout:
            interruption === "stop" || interruption === "session"
              ? 3000
              : 60000,
        },
      );
      const report = (await portal.evaluate(
        () => window.__AVIS_V11_RUN__,
      )) as EngineRun;
      assert.deepEqual(
        report.results.map((t) => t.status),
        expected,
        label,
      );
      const saved = await native();
      const verified: unknown[] = [];
      for (const result of report.results)
        for (const f of result.files) {
          if (!f.downloadConfirmed) continue;
          const item = saved.find((d) => d.id === f.downloadId);
          assert(item && item.state === "complete");
          const expectedFile = tasks
            .find((t) => t.id === result.taskId)!
            .files.find((v) => v.id === f.fileId)!;
          const bytes = readFileSync(item.filename);
          assert.equal(hash(bytes), hash(expectedFile.body));
          assert.equal(f.sha256, hash(bytes));
          assert.equal(bytes.length, expectedFile.body.length);
          // Browser may uniquify the basename. The validated suffix must survive.
          const actual = basename(item.filename);
          assert.equal(f.actualFileName, actual);
          assert(
            actual === f.fileName ||
              actual.replace(/ \(\d+\)(?=\.[^.]+$)/, "") === f.fileName,
          );
          verified.push({
            key: expectedFile.key ?? expectedFile.id,
            sha256: hash(bytes),
            bytes: bytes.length,
            filenamePreservedOrUniquified: true,
          });
        }
      assert.deepEqual(unexpected, []);
      evidence.push({
        label,
        statuses: expected,
        mutations,
        verified,
        events: [...events],
      });
      console.log(`${label}: ${verified.length} disk files verified`);
      if (interruption === "stop" || interruption === "session")
        await portal.goto("https://avis2.taxes.gov.az/member/tasks");
    };

    const captureIndex = process.env.AVIS_ATTACHMENT_CAPTURE_INDEX;
    if (captureIndex) {
      const captures = JSON.parse(readFileSync(captureIndex, "utf8")) as {
        key: string;
        fileId: string;
        path: string;
        sha256: string;
        size: number;
        attachments: Attachment[];
        headers: Record<string, string>;
      }[];
      const replay = captures.map((c, i) => {
        const body = readFileSync(resolve(dirname(captureIndex), c.path));
        assert.equal(hash(body), c.sha256);
        assert.equal(body.length, c.size);
        return makeTask(`capture-${i}`, "ExamineDoc", [
          {
            id: c.fileId,
            name: String(c.attachments[0]!.name ?? c.attachments[0]!.fileName),
            body,
            headers: c.headers,
            aliases: c.attachments,
            key: c.key,
          },
        ]);
      });
      await run(
        "original capture bytes",
        replay,
        replay.map(() => "READ_MARKED"),
      );
    }
    for (const type of types) {
      const good = (id: string) =>
        makeTask(id, type, [
          file(
            id + "-html",
            "letter.htm",
            Buffer.from("\uFEFF<h1>Ərizə</h1><p>Mətn</p>", "utf16le"),
            "text/html",
          ),
          file(
            id + "-xls",
            "book.xls",
            '<html xmlns:x="urn:schemas-microsoft-com:office:excel"><table><tr><td>1</td></tr></table></html>',
            "text/html",
          ),
        ]);
      await run(
        `${type} multiple attachments`,
        [good("multi-" + type), good("next-" + type)],
        ["READ_MARKED", "READ_MARKED"],
      );
      const delayed = good("delayed-" + type);
      delayed.confirmReadAfterPolls = 11;
      const afterDelayed = good("after-delayed-" + type);
      await run(
        `${type} delayed read finishes before the next notice`,
        [delayed, afterDelayed],
        ["READ_MARKED", "READ_MARKED"],
      );
      assert.equal(delayed.readPolls, 11);
      const confirmed = events.indexOf(`${delayed.id}:read-confirmed`);
      const nextStarted = events.findIndex((event) =>
        event.startsWith(`${afterDelayed.id}:`),
      );
      assert(confirmed >= 0 && nextStarted > confirmed);
      for (const failure of [
        "metadata",
        "metadata-after-save",
        "download",
        "read",
        "deny",
      ] as const) {
        const bad = good("bad-" + type);
        bad.failure = failure;
        const next = good("later-" + type);
        const status =
          failure === "metadata" || failure === "metadata-after-save"
            ? "ATTACHMENTS_CHANGED"
            : failure === "read"
              ? "SERVER_READ_UNCONFIRMED"
              : failure === "download"
                ? "SERVER_DOWNLOAD_UNCONFIRMED"
                : "DOWNLOAD_INCOMPLETE";
        await run(
          `${type} ${failure} continues`,
          [bad, next],
          [status, "READ_MARKED"],
        );
        if (failure === "metadata-after-save")
          assert.equal(
            events.some(
              (e) => e === `${bad.id}:native-complete-before-mutation`,
            ),
            false,
          );
      }
    }
    for (const type of types) {
      const expiredXml =
        '<e:Error xmlns:e="urn:storage"><e:Code>401</e:Code><e:Message>Unauthorized</e:Message></e:Error>';
      const interrupted = makeTask(`xml-auth-${type}`, type, [
        file("expired-xml", "letter.xml", expiredXml, "application/xml"),
      ]);
      const untouched = makeTask(`untouched-${type}`, "ExamineDoc", [
        file("untouched-file", "later.txt", "Document"),
      ]);
      await run(
        `${type} XML login response stops queue`,
        [interrupted, untouched],
        ["TASK_ERROR"],
      );
      assert(events.every((e) => !e.startsWith(`${untouched.id}:`)));
      assert.equal(mutations, 0);
    }
    for (const phase of ["status", "read"] as const) {
      for (const [replyIndex, reply] of [
        { contentType: "text/plain", body: "Session expired" },
        {
          status: 403,
          contentType: "application/json",
          body: '{"error":"invalid_token"}',
        },
        { contentType: "application/json", body: "Session expired" },
        {
          contentType: "application/json",
          body: '<html><head><meta charset="utf-8"><style>p{color:red}</style></head><body><p>Session expired</p></body></html>',
        },
        {
          contentType: "application/json",
          body: Buffer.from('\uFEFF{"errors":["invalid_token"]}', "utf16le"),
        },
        {
          contentType: "application/json",
          body: Buffer.from('{"error":"invalid_token"}', "utf16le").swap16(),
        },
        {
          status: 500,
          contentType: "application/json",
          body: '{"error":"invalid_token"}',
        },
        {
          status: 403,
          contentType: "application/xml",
          body: '<e:Error xmlns:e="urn:storage"><e:Code>ExpiredToken</e:Code></e:Error>',
        },
        {
          contentType: "application/json; charset=utf-8",
          body: Buffer.from('{"error":"invalid_token"}', "utf16le"),
        },
        {
          contentType: "application/json; charset=utf-8",
          body: Buffer.from('{"error":"invalid_token"}', "utf16le").swap16(),
        },
        {
          contentType: "application/json",
          body: '{"errors":[["invalid_token"]]}',
        },
        {
          contentType: "application/json",
          body: '{"error":"invalid_token","error_description":"The access token expired"}',
        },
        {
          contentType: "text/plain; charset=utf-8",
          body: Buffer.from(
            "\uFEFFAuthentication\t\trequired",
            "utf16le",
          ).swap16(),
        },
      ].entries()) {
        const interrupted = makeTask(`auth-${phase}`, "ExamineDoc", [
          file("auth-file", "notice.txt", "A complete notice"),
        ]);
        if (phase === "status") interrupted.statusReply = reply;
        else interrupted.readReply = reply;
        await run(
          `${phase} rejects login response ${replyIndex} ${reply.contentType}`,
          [
            interrupted,
            makeTask("untouched-auth", "ExamineDoc", [
              file("untouched-file", "later.txt", "Document"),
            ]),
          ],
          ["TASK_ERROR"],
        );
        assert(events.every((e) => !e.startsWith("untouched-auth:")));
        assert.equal(mutations, phase === "read" ? 1 : 0);
      }
    }
    for (const type of types) {
      await run(
        `${type} JSON string session loss stops queue`,
        [
          makeTask("scalar-auth", type, [
            file(
              "scalar-login",
              "response.json",
              '"Session expired"',
              "application/json",
            ),
            file("untouched-attachment", "untouched.txt", "Untouched document"),
          ]),
          makeTask("untouched-next", type, [
            file("next", "next.txt", "Next document"),
          ]),
        ],
        ["TASK_ERROR"],
      );
      assert(events.every((e) => !e.startsWith("untouched-next:")));
      assert.equal(mutations, 0);
    }
    for (const failed of [
      file(
        "prefix-auth",
        "response.bin",
        "Proxy response: <h1>Unauthorized</h1>",
      ),
      file(
        "custom-auth",
        "response.htm",
        "<app-root><p>Session expired</p></app-root>",
        "text/html",
      ),
      file(
        "nested-auth",
        "response.json",
        '{"errors":[["invalid_token"]]}',
        "application/json",
      ),
      file(
        "encoding-auth",
        "response.txt",
        Buffer.from("Session expired", "utf16le"),
        "text/plain; charset=utf-8",
      ),
    ]) {
      await run(
        `${failed.id} stops queue`,
        [
          makeTask("concealed-auth", "ExamineDoc", [failed]),
          makeTask("untouched-next", "ExamineDoc", [
            file("next", "next.txt", "Next document"),
          ]),
        ],
        ["TASK_ERROR"],
      );
      assert(events.every((e) => !e.startsWith("untouched-next:")));
      assert.equal(mutations, 0);
    }
    const failures = [
      file(
        "prefix-error",
        "response.bin",
        "Proxy response: <h1>503 Service Unavailable</h1>",
      ),
      file("scalar-json", "response.json", '"Bad Gateway"', "application/json"),
      file("scalar-bin", "response.bin", '"Service unavailable"'),
      file(
        "nested-array",
        "response.json",
        '{"errors":[["Bad Gateway"]]}',
        "application/json",
      ),
      file(
        "custom-error",
        "response.htm",
        "<app-root><p>Bad Gateway</p></app-root>",
        "text/html",
      ),
    ];
    await run(
      "concealed server errors continue with retained successful attachments",
      [
        ...failures.map((failed, index) =>
          makeTask(`error-${index}`, "ExamineDoc", [
            failed,
            file(`kept-${index}`, "kept.txt", "Complete retained document"),
          ]),
        ),
        makeTask("after-errors", "ExamineDoc", [
          file("after-errors-file", "next.txt", "Next document"),
        ]),
      ],
      [...failures.map(() => "DOWNLOAD_INCOMPLETE"), "READ_MARKED"],
    );
    assert.equal(mutations, 1);
    await run(
      "BOM-less UTF-16 bytes override misleading charset without changing files",
      [
        makeTask("utf16-documents", "ExamineDoc", [
          file(
            "utf16le-html",
            "letter.htm",
            Buffer.from("<h1>Ərizə</h1><p>Mətn</p>", "utf16le"),
            "text/html; charset=utf-8",
          ),
          file(
            "utf16be-html",
            "letter.htm",
            Buffer.from("<h1>Ərizə</h1><p>Mətn</p>", "utf16le").swap16(),
            "text/html; charset=utf-8",
          ),
          file(
            "utf16le-json",
            "record.json",
            Buffer.from('{"mətn":"Ərizə"}', "utf16le"),
            "application/json; charset=utf-8",
          ),
          file(
            "utf16be-json",
            "record.json",
            Buffer.from('{"mətn":"Ərizə"}', "utf16le").swap16(),
            "application/json; charset=utf-8",
          ),
          file(
            "custom-document",
            "letter.htm",
            "<app-root><p>Bad Gateway is a documented response.</p></app-root>",
            "text/html",
          ),
        ]),
      ],
      ["READ_MARKED"],
    );
    await run(
      "nested JSON and heading-free HTML errors continue",
      [
        makeTask("nested-error", "ExamineDoc", [
          file(
            "nested-json",
            "response.json",
            '{"error":{"status":503,"message":"Service unavailable"}}',
            "application/json",
          ),
        ]),
        makeTask("body-error", "IntDocExamine", [
          file("body-html", "letter.htm", "<p>Bad Gateway</p>", "text/html"),
        ]),
        makeTask("padded-error", "OutDocExamine", [
          file(
            "padded",
            "response.bin",
            " ".repeat(9000) + "Service unavailable",
          ),
        ]),
        makeTask("document-example", "ExamineDoc", [
          file(
            "example",
            "example.json",
            '{"error":{"status":503,"message":"Service unavailable"},"description":"Documented response"}',
            "application/json",
          ),
        ]),
      ],
      [
        "DOWNLOAD_INCOMPLETE",
        "DOWNLOAD_INCOMPLETE",
        "DOWNLOAD_INCOMPLETE",
        "READ_MARKED",
      ],
    );
    for (const type of types) {
      for (const failure of ["http401", "stop", "session"] as const) {
        const interrupted = makeTask(
          "interrupted",
          type,
          [file("hold", "hold.htm", "<p>Letter</p>", "text/html")],
          failure,
        );
        await run(
          `${type} global ${failure}`,
          [
            interrupted,
            makeTask("untouched", "IntDocExamine", [
              file("later", "later.txt", "hello"),
            ]),
          ],
          [failure === "stop" ? "STOPPED_BY_USER" : "TASK_ERROR"],
        );
        assert(events.every((event) => !event.startsWith("untouched:")));
      }
    }
    await run(
      "HTTP 200 error continues",
      [
        makeTask("bad-html", "ExamineDoc", [
          file("error", "letter.htm", "<h1>502 Bad Gateway</h1>", "text/html"),
        ]),
        makeTask("good-json", "IntDocExamine", [
          file(
            "json",
            "data.json",
            '{"error":"documented example"}',
            "application/json",
          ),
        ]),
      ],
      ["DOWNLOAD_INCOMPLETE", "READ_MARKED"],
    );
    const formats = [
      "pixels.png",
      "pixels.jpg",
      "pixels.gif",
      "pixels.tiff",
      "workbook.xls",
      "empty.7z",
    ];
    const longAttribute = "x".repeat(10000);
    for (const type of types) {
      const failedId = `formatted-error-${type}`;
      await run(
        `${type} described and formatted errors keep successes and continue`,
        [
          makeTask(failedId, type, [
            file(
              "described-error",
              "reply.json",
              '{"error":"server_error","error_description":"Storage unavailable"}',
              "application/json",
            ),
            file(
              "wrapped-error",
              "reply.txt",
              Buffer.from("\uFEFFService\r\nunavailable", "utf16le"),
              "text/plain",
            ),
            file(
              "block-error",
              "reply.htm",
              "<p>Bad</p><p>Gateway</p>",
              "text/html",
            ),
            file(
              "break-error",
              "reply.htm",
              "<div>Service<br>unavailable</div>",
              "text/html",
            ),
            file("retained", "retained.csv", "item,amount\nA,5\n", "text/csv"),
          ]),
          makeTask(`after-formatted-${type}`, type, [
            file(
              "late-word",
              "late.doc",
              `<html data-padding="${longAttribute}" xmlns:w="urn:schemas-microsoft-com:office:word"><body><p>Letter</p></body></html>`,
              "application/msword",
            ),
            file(
              "late-excel",
              "late.xls",
              `<Workbook data-padding="${longAttribute}" xmlns="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet/></Workbook>`,
              "application/vnd.ms-excel",
            ),
            file(
              "late-xhtml",
              "late.xml",
              `<html data-padding="${longAttribute}" xmlns="http://www.w3.org/1999/xhtml"><body><p>Letter</p></body></html>`,
              "text/html",
            ),
            file(
              "word-html",
              "word-html.doc",
              '<!doctype html><html xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"></head><body><p>Ərizə&nbsp;mətni<br>İkinci sətir</p></body></html>',
              "application/msword",
            ),
            file(
              "document-example",
              "example.json",
              '{"error":"invalid_token","error_description":"Example","description":"Documented response"}',
              "application/json",
            ),
          ]),
        ],
        ["DOWNLOAD_INCOMPLETE", "READ_MARKED"],
      );
      assert(
        events
          .filter((e) => e.startsWith(failedId + ":"))
          .every((e) => !e.includes(":POST:") && !e.includes(":PUT:")),
      );
      await run(
        `${type} described token rejection stops all attachments and tasks`,
        [
          makeTask(`described-auth-${type}`, type, [
            file(
              "described-auth",
              "reply.json",
              '{"error":"invalid_token","error_description":"The access token expired"}',
              "application/json",
            ),
            file("untouched-file", "untouched.txt", "Untouched document"),
          ]),
          makeTask("untouched-next", type, [
            file("next", "next.txt", "Next document"),
          ]),
        ],
        ["TASK_ERROR"],
      );
      assert(events.every((e) => !e.startsWith("untouched-next:")));
      assert.equal(tasks[0]!.fetched.has("untouched-file"), false);
      assert.equal(mutations, 0);
    }
    for (const type of types) {
      await run(
        `${type} styled error keeps other attachments and continues`,
        [
          makeTask(`styled-error-${type}`, type, [
            file(
              "styled-error",
              "failed.htm",
              '<html><head><meta charset="utf-8"><style>p{color:red}</style></head><body><p>Bad Gateway</p></body></html>',
              "text/html",
            ),
            file("retained-csv", "kept.csv", "item,amount\nA,5\n", "text/csv"),
          ]),
          makeTask(`after-styled-${type}`, type, [
            file(
              "xml-document",
              "interface.xml",
              "<record><title>Sign in</title><h1>Unauthorized</h1><description>Documented interface</description></record>",
              "application/xml",
            ),
          ]),
        ],
        ["DOWNLOAD_INCOMPLETE", "READ_MARKED"],
      );
      assert(
        events
          .filter((e) => e.startsWith(`styled-error-${type}:`))
          .every((e) => !e.includes(":POST:") && !e.includes(":PUT:")),
      );
      const files = formats.map((name, i) =>
        file(
          `format-${i}`,
          name,
          readFileSync(resolve("tests/fixtures/formats", name)),
        ),
      );
      files.push(
        file(
          "ansi-rtf",
          "letter.doc",
          Buffer.concat([
            Buffer.from("{\\rtf1\\ansi\\ansicpg1252 Caf", "ascii"),
            Buffer.from([0xe9]),
            Buffer.from("}", "ascii"),
          ]),
          "application/msword",
        ),
        file(
          "binary-rtf",
          "letter.rtf",
          "{\\rtf1\\ansi {\\*\\fixture\\bin4 {}\\x}Visible text}",
          "application/rtf",
        ),
      );
      await run(
        `${type} real synthetic binary formats`,
        [makeTask(`formats-${type}`, type, files)],
        ["READ_MARKED"],
      );
      await run(
        `${type} truncated file continues`,
        [
          makeTask(`truncated-${type}`, type, [
            file("truncated", "pixels.png", files[0]!.body.subarray(0, 16)),
          ]),
          makeTask(`after-truncated-${type}`, type, [
            file("good", "notes.txt", "A complete document"),
          ]),
        ],
        ["DOWNLOAD_INCOMPLETE", "READ_MARKED"],
      );
      await run(
        `${type} malformed RTF continues`,
        [
          makeTask(`bad-rtf-${type}`, type, [
            file("bad-rtf", "letter.rtf", "{\\rtf1\\ansi Truncated"),
          ]),
          makeTask(`after-rtf-${type}`, type, [
            file("good-rtf", "letter.rtf", "{\\rtf1 A complete document}"),
          ]),
        ],
        ["DOWNLOAD_INCOMPLETE", "READ_MARKED"],
      );
    }
    await run(
      "plain error and SOAP fault continue",
      [
        makeTask("plain-error", "ExamineDoc", [
          file("plain", "notes.txt", "Service unavailable", "text/plain"),
        ]),
        makeTask("soap-error", "ExamineDoc", [
          file(
            "soap",
            "response.xml",
            '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><s:Fault><faultcode>Server</faultcode><faultstring>Unavailable</faultstring></s:Fault></s:Body></s:Envelope>',
            "application/xml",
          ),
        ]),
        makeTask("after-errors", "ExamineDoc", [
          file("good", "notes.txt", "Document body"),
        ]),
      ],
      ["DOWNLOAD_INCOMPLETE", "DOWNLOAD_INCOMPLETE", "READ_MARKED"],
    );
    for (const type of types) {
      await run(
        `${type} scalar errors and namespaced XHTML errors retain later files`,
        [
          makeTask("scalar-errors", type, [
            file(
              "scalar-errors-file",
              "error.json",
              '{"errors":"Bad Gateway"}',
              "application/json",
            ),
            file("kept-scalar", "kept.csv", "item,amount\nA,1\n", "text/csv"),
          ]),
          makeTask("xhtml-error", type, [
            file(
              "xhtml-error-file",
              "error.xhtml",
              xhtml(
                "503 Service Unavailable",
                "<x:p>Proxy failure. Try again later.</x:p>",
              ),
              "application/xhtml+xml",
            ),
            file("kept-xhtml", "kept.txt", "Complete retained attachment"),
          ]),
          makeTask("xhtml-good", type, [
            file(
              "prefixed-xml-file",
              "prefixed.xml",
              xhtml("Ərizə", "<x:p>Sənəd mətni</x:p>"),
              "text/html",
            ),
            file(
              "xhtml-good-file",
              "letter.xhtml",
              xhtml(
                "Ərizə",
                '<x:p>Sənəd mətni</x:p><x:script>document.documentElement.dataset.xhtmlExecuted="true"</x:script><x:img src="https://fixture.invalid/must-not-load.png"/>',
              ),
              "application/xhtml+xml",
            ),
            file(
              "good-scalar",
              "example.json",
              '{"errors":"invalid_token","description":"Documented example"}',
              "application/json",
            ),
          ]),
        ],
        ["DOWNLOAD_INCOMPLETE", "DOWNLOAD_INCOMPLETE", "READ_MARKED"],
      );
      assert.equal(mutations, type === "AdminDocReview" ? 2 : 1);
      assert.equal(
        await portal.evaluate(
          () => document.documentElement.dataset.xhtmlExecuted,
        ),
        undefined,
      );
      for (const [label, failed] of [
        [
          "scalar errors",
          file(
            "scalar-auth",
            "reply.json",
            '{"errors":"invalid_token"}',
            "application/json",
          ),
        ],
        [
          "XHTML heading",
          file(
            "xhtml-auth",
            "reply.xhtml",
            xhtml("Sign in", "<x:p>Please authenticate.</x:p>"),
            "application/xhtml+xml",
          ),
        ],
        [
          "XHTML form",
          file(
            "xhtml-form",
            "reply.xhtml",
            '<x:form xmlns:x="http://www.w3.org/1999/xhtml"><x:input type="password"/></x:form>',
            "application/xhtml+xml",
          ),
        ],
      ] as const) {
        await run(
          `${type} ${label} authentication halts all processing`,
          [
            makeTask("auth", type, [
              failed,
              file("untouched-file", "untouched.txt", "Unrequested attachment"),
            ]),
            makeTask("untouched", type, [
              file("next-unrequested", "next.txt", "Unrequested document"),
            ]),
          ],
          ["TASK_ERROR"],
        );
        assert.equal(mutations, 0);
        assert(events.every((event) => !event.startsWith("untouched:")));
        assert.equal(tasks[0]!.fetched.size, 1);
      }
    }
    for (const responseAt of ["statusReply", "readReply"] as const) {
      for (const reply of [
        { contentType: "application/json", body: '{"errors":"invalid_token"}' },
        {
          contentType: "application/xhtml+xml",
          body: xhtml("Sign in", "<x:p>Please authenticate.</x:p>"),
        },
      ]) {
        const rejected = makeTask("auth-control", "ExamineDoc", [
          file("control-file", "control.txt", "Complete document"),
        ]);
        rejected[responseAt] = reply;
        await run(
          `${responseAt} ${reply.contentType} authentication halts the queue`,
          [
            rejected,
            makeTask("untouched", "ExamineDoc", [
              file("next-control", "next.txt", "Unrequested document"),
            ]),
          ],
          ["TASK_ERROR"],
        );
        assert.equal(mutations, responseAt === "readReply" ? 1 : 0);
        assert(events.every((event) => !event.startsWith("untouched:")));
      }
    }
    const rename = await worker.evaluateHandle(() => {
      const listener = (
        _item: chrome.downloads.DownloadItem,
        suggest: (value?: chrome.downloads.FilenameSuggestion) => void,
      ) => {
        suggest({ filename: "forced.htm", conflictAction: "uniquify" });
      };
      chrome.downloads.onDeterminingFilename.addListener(listener);
      return listener;
    });
    // Remove this override at the task boundary, outside its callback. An
    // empty suggestion can replace the next file's requested Blob basename;
    // removing the listener inside its callback can discard that suggestion.
    removeFilenameOverride = () =>
      worker.evaluate(
        (listener) =>
          chrome.downloads.onDeterminingFilename.removeListener(listener),
        rename,
      );
    try {
      await run(
        "browser changed extension is not confirmed",
        [
          makeTask("renamed", "ExamineDoc", [
            file(
              "renamed-file",
              "book.xls",
              '<html xmlns:x="urn:schemas-microsoft-com:office:excel"><table><tr><td>1</td></tr></table></html>',
              "text/html",
            ),
          ]),
          makeTask("after-renamed", "ExamineDoc", [
            file("after-rename", "after-rename.txt", "Complete document"),
          ]),
        ],
        ["DOWNLOAD_INCOMPLETE", "READ_MARKED"],
      );
      const renamed = (await native()).find((d) =>
        basename(d.filename).startsWith("forced"),
      );
      assert(renamed && renamed.state === "complete");
      assert.equal(
        hash(readFileSync(renamed.filename)),
        hash(tasks[0]!.files[0]!.body),
      );
      assert.equal(mutations, 1);
      assert(
        events
          .filter((e) => e.startsWith("renamed:"))
          .every((e) => !e.includes(":POST:") && !e.includes(":PUT:")),
      );
    } finally {
      await worker.evaluate(
        (listener) =>
          chrome.downloads.onDeterminingFilename.removeListener(listener),
        rename,
      );
      removeFilenameOverride = undefined;
      await rename.dispose();
    }
    mkdirSync(resolve("test-results"), { recursive: true });
    writeFileSync(
      resolve("test-results/reaudit-browser-attachments.json"),
      JSON.stringify(
        {
          browser: context.browser()?.version(),
          captureReplay: !!captureIndex,
          network: "All responses modeled locally; no live AVIS",
          evidence,
        },
        null,
        2,
      ),
    );
  } finally {
    await context?.close();
    assert(
      resolve(scratch).startsWith(scratchRoot + sep) &&
        basename(scratch).startsWith("attachments-browser-"),
    );
    rmSync(scratch, {
      recursive: true,
      force: true,
      maxRetries: 3,
      retryDelay: 100,
    });
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
