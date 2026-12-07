import assert from "node:assert/strict";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { type BrowserContext, chromium } from "playwright-core";
import type { EngineRun } from "../src/features/task-processing/engine-types.ts";
import type {
  ProcessingSettings,
  TaskType,
} from "../src/features/task-processing/settings.ts";
import { htmlLetter } from "../tests/fixtures/html-letter.ts";
import { pdfDocument } from "../tests/fixtures/pdf-document.ts";

function gate() {
  let resolveGate!: () => void;
  const promise = new Promise<void>((resolve) => {
    resolveGate = resolve;
  });
  return { promise, resolve: resolveGate };
}

async function deadline<T>(promise: Promise<T>, ms = 20_000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error("Browser fixture operation timed out")),
          ms,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const output = resolve(root, ".output/chrome-mv3");
  const evidence = resolve(root, "test-results");
  const scratchRoot = resolve(root, ".migration");
  mkdirSync(evidence, { recursive: true });
  mkdirSync(scratchRoot, { recursive: true });
  const scratch = mkdtempSync(resolve(scratchRoot, "smoke-"));
  const profile = resolve(scratch, "profile");
  const downloadDirectory = resolve(scratch, "downloads");
  mkdirSync(resolve(profile, "Default"), { recursive: true });
  mkdirSync(downloadDirectory, { recursive: true });
  writeFileSync(
    resolve(profile, "Default/Preferences"),
    JSON.stringify({
      download: {
        default_directory: downloadDirectory,
        prompt_for_download: false,
      },
      profile: { default_content_setting_values: { automatic_downloads: 2 } },
    }),
  );
  const extension = resolve(scratch, "extension");
  cpSync(output, extension, { recursive: true });
  const manifestPath = resolve(extension, "manifest.json");
  const manifest = JSON.parse(
    readFileSync(manifestPath, "utf8"),
  ) as chrome.runtime.ManifestV3;
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.action?.default_popup, "popup.html");
  assert.deepEqual(manifest.permissions, [
    "activeTab",
    "scripting",
    "storage",
    "downloads",
  ]);
  assert.equal(manifest.host_permissions, undefined);
  // Playwright cannot issue the toolbar activeTab user gesture. Only this test
  // copy receives a host grant; production scripts and native APIs are unchanged.
  manifest.host_permissions = ["https://avis2.taxes.gov.az/*"];
  writeFileSync(manifestPath, JSON.stringify(manifest));
  const settings: ProcessingSettings = {
    taskTypes: [
      "AdminDocReview",
      "ExamineDoc",
      "IntDocExamine",
      "OutDocExamine",
    ],
    allTasks: false,
    maxTasks: 3,
    intervalSeconds: 0.1,
  };
  const tasks = settings.taskTypes.map((taskType, index) => ({
    taskType,
    taskId: "task-" + (index + 1),
    documentId: "doc-" + (index + 1),
    taskNumber: "number-" + (index + 1),
    fileId: "file-" + (index + 1),
  }));
  const row = (task: (typeof tasks)[number]) =>
    `<tr data-row-key="${task.taskType}#${task.documentId}#${task.taskId}#NEW"><td class="ant-table-selection-column"><input type="checkbox"></td><td data-testid="name-${task.taskId}">${task.taskType} fixture</td></tr>`;
  const downloaded = new Set<string>();
  const read = new Set<string>();
  const requests: { method: string; path: string }[] = [];
  const browserErrors: string[] = [];
  const blocked: string[] = [];
  let heldFile: string | null = tasks[0]?.fileId ?? null;
  let heldMutation: string | null = null;
  let htmlAttachment = false;
  let formatAttachment: {
    suffix: string;
    contentType: string;
    body: string | Buffer;
  } | null = null;
  let failedFile: string | null = null;
  const htmlBody = htmlLetter.replace(
    "</body>",
    '<script>throw new Error("Attachment must not execute");</script>' +
      '<img src="https://attachment.invalid/probe.png"></body>',
  );
  let fileReached = gate();
  let fileGate = gate();
  let mutationReached = gate();
  let mutationGate = gate();
  let context: BrowserContext | undefined;
  try {
    context = await chromium.launchPersistentContext(profile, {
      executablePath:
        process.env.AVIS_CHROMIUM_EXECUTABLE ?? chromium.executablePath(),
      channel: "chromium",
      headless: true,
      acceptDownloads: true,
      downloadsPath: downloadDirectory,
      viewport: { width: 360, height: 760 },
      args: [
        "--disable-extensions-except=" + extension,
        "--load-extension=" + extension,
      ],
    });
    context.on("weberror", (error) =>
      browserErrors.push(error.error().message),
    );
    await context.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.protocol === "chrome-extension:") return route.continue();
      if (url.origin !== "https://avis2.taxes.gov.az") {
        blocked.push(request.url());
        return route.abort();
      }
      if (url.pathname === "/member/tasks")
        return route.fulfill({
          contentType: "text/html",
          body:
            '<!doctype html><html><head><title>Isolated AVIS fixture</title></head><body><table data-testid="task-table"><tbody>' +
            tasks.map(row).join("") +
            '<tr data-row-key="FutureTask#future-doc#future-task#NEW"><td>Unknown type</td></tr></tbody></table></body></html>',
        });
      if (url.pathname === "/favicon.ico")
        return route.fulfill({ status: 204 });
      const method = request.method();
      const path = url.pathname;
      requests.push({ method, path: path + url.search });
      const json = (value: unknown) =>
        route.fulfill({
          contentType: "application/json",
          body: JSON.stringify(value),
        });
      for (const task of tasks) {
        if (path === "/api/task-management/public/v1/task/" + task.taskId)
          return json({
            task: {
              taskNumber: task.taskNumber,
              status: read.has(task.taskId) ? "READ" : "NEW",
              isNew: !read.has(task.taskId),
              lastAction: { code: read.has(task.taskId) ? "READ" : "CREATED" },
            },
          });
        if (
          path ===
          "/api/order/public/v1/tasks/adminDocReview/" +
            task.taskNumber +
            "/actions"
        )
          return json({
            reviewComplete: !read.has(task.taskId),
            sendForReaders: true,
          });
        const actionPaths = [
          "/api/karg/public/v1/examineDoc/" + task.taskId + "/actions",
          "/api/internal/public/v1/tasks/intDocExamine/" +
            task.taskId +
            "/actions",
          "/api/outgoing/public/v1/outDocExamine/" + task.taskId + "/actions",
        ];
        if (method === "GET" && actionPaths.includes(path))
          return json({ examine: true, read: true });
        const statusPaths: Record<TaskType, string> = {
          AdminDocReview:
            "/api/order/public/v1/tasks/exec/review/" + task.taskNumber,
          ExamineDoc:
            "/api/karg/public/v1/incoming/tasks/exec/" +
            task.taskId +
            "/readTaskInfo",
          IntDocExamine:
            "/api/internal/public/v1/tasks/acquaintce/" + task.taskId,
          OutDocExamine:
            "/api/outgoing/public/v1/tasks/acquaintance/" + task.taskId,
        };
        if (path === statusPaths[task.taskType])
          return json({
            ...(task.taskType === "OutDocExamine"
              ? { isDownloaded: downloaded.has(task.taskId) }
              : { downloaded: downloaded.has(task.taskId) }),
            isRead: read.has(task.taskId),
            task: { status: read.has(task.taskId) ? "READ" : "NEW" },
          });
        const attachmentPaths: Record<TaskType, string> = {
          AdminDocReview:
            "/api/order/public/v1/primary/" +
            task.documentId +
            "/attachmentFiles",
          ExamineDoc:
            "/api/karg/public/v1/incoming/documents/" +
            task.documentId +
            "/attachmentFiles",
          IntDocExamine:
            "/api/internal/public/v1/documents/" +
            task.documentId +
            "/attachmentFiles",
          OutDocExamine:
            "/api/outgoing/public/v1/documents/" +
            task.documentId +
            "/attachmentFiles",
        };
        if (path === attachmentPaths[task.taskType]) {
          const files = [
            {
              fileId: task.fileId,
              name:
                task.fileId +
                (formatAttachment?.suffix ??
                  (htmlAttachment ? ".htm" : ".pdf")),
              main: true,
              attachmentType: "MAIN_SIGN",
            },
          ];
          return json(
            task.taskType === "AdminDocReview"
              ? files
              : { attachmentFiles: files },
          );
        }
        if (
          path === "/api/file-storage/public/v2/file" &&
          url.searchParams.get("fileId") === task.fileId
        ) {
          if (heldFile === task.fileId) {
            fileReached.resolve();
            await fileGate.promise;
          }
          if (failedFile === task.fileId)
            return route.fulfill({ status: 404, body: "File unavailable" });
          if (task.taskType !== "AdminDocReview") downloaded.add(task.taskId);
          if (formatAttachment)
            return route.fulfill({
              contentType: formatAttachment.contentType,
              headers: {
                "content-disposition": `attachment; filename="${task.fileId}${formatAttachment.suffix}"`,
                "content-length": String(
                  Buffer.byteLength(formatAttachment.body),
                ),
              },
              body: formatAttachment.body,
            });
          if (htmlAttachment)
            return route.fulfill({
              contentType: "text/html",
              headers: {
                "content-disposition": `attachment;filename=${task.fileId}.htm;filename*=UTF-8''${task.fileId}.htm`,
                "content-length": String(Buffer.byteLength(htmlBody)),
              },
              body: htmlBody,
            });
          return route.fulfill({
            contentType: "application/pdf",
            body: pdfDocument(task.fileId),
          });
        }
        if (
          method === "PUT" &&
          path ===
            "/api/order/public/v1/tasks/review/downloaded/" + task.taskNumber
        ) {
          if (heldMutation === path) {
            mutationReached.resolve();
            await mutationGate.promise;
          }
          downloaded.add(task.taskId);
          return route.fulfill({ status: 204 });
        }
        if (
          (method === "PUT" &&
            path ===
              "/api/order/public/v1/tasks/review/complete/" +
                task.taskNumber) ||
          (method === "POST" &&
            path ===
              "/api/karg/public/v1/incoming/tasks/exec/" +
                task.taskId +
                "/markAsRead") ||
          (method === "POST" &&
            path ===
              "/api/internal/public/v1/tasks/acquaintce/" +
                task.taskId +
                "/markAsRead") ||
          (method === "POST" &&
            path ===
              "/api/outgoing/public/v1/tasks/acquaintance/" +
                task.taskId +
                "/markAsRead")
        ) {
          read.add(task.taskId);
          return route.fulfill({ status: 204 });
        }
      }
      browserErrors.push("Unexpected fixture route: " + method + " " + path);
      return route.fulfill({ status: 500 });
    });
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker", { timeout: 15_000 }));
    const browserDownloads = () =>
      worker.evaluate(async () =>
        (await chrome.downloads.search({})).sort((a, b) => a.id - b.id),
      );
    const extensionId = new URL(worker.url()).host;
    const popup = await context.newPage();
    const portal = await context.newPage();
    // DevTools allow/allowAndName overrides extensions' requested filenames.
    // Use normal browser behavior and this isolated profile's download directory.
    const downloadPolicy = await context.newCDPSession(portal);
    await downloadPolicy.send("Browser.setDownloadBehavior", {
      behavior: "default",
      eventsEnabled: true,
    });
    await portal.goto("https://avis2.taxes.gov.az/member/tasks");
    // The engine must work without access to portal Webpack modules.
    await portal.evaluate(() => {
      localStorage.setItem("aztax-jwt", "eyJ0ZXN0.eyJ0ZXN0.c2lnbmF0dXJl");
    });
    await portal.evaluate(() =>
      document.addEventListener(
        "click",
        (event) => {
          if (
            event.target instanceof HTMLAnchorElement &&
            event.target.download
          )
            event.preventDefault();
        },
        true,
      ),
    );
    const targetTabId = await worker.evaluate(
      async () =>
        (await chrome.tabs.query({})).find(
          (tab) => tab.url === "https://avis2.taxes.gov.az/member/tasks",
        )?.id,
    );
    assert(targetTabId !== undefined);
    await worker.evaluate(
      (value) => chrome.storage.local.set({ avisSettings: value }),
      settings,
    );
    await portal.bringToFront();
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    await popup
      .getByText(
        "Portal hazırdır. Parametrləri seçib emalı başlada bilərsiniz.",
        { exact: true },
      )
      .waitFor({ timeout: 15_000 });
    const launch = await deadline(
      popup.evaluate(
        ({ tabId, settings }) =>
          chrome.runtime.sendMessage({
            type: "portal/start",
            targetTabId: tabId,
            settings,
          }),
        { tabId: targetTabId, settings },
      ),
    );
    assert.equal(launch.ok, true);
    await deadline(fileReached.promise);
    assert.equal(
      await portal.evaluate(() => window.__AVIS_EXTENSION_RUNNING__),
      true,
    );
    await popup.waitForFunction(
      () => !(document.querySelector("#stop") as HTMLButtonElement).disabled,
    );
    await popup.screenshot({
      path: resolve(evidence, "popup-running.png"),
      fullPage: true,
    });
    fileGate.resolve();
    await portal.waitForFunction(
      () =>
        window.__AVIS_EXTENSION_RUNNING__ === false &&
        Boolean(window.__AVIS_V11_RUN__),
      undefined,
      { timeout: 20_000 },
    );
    const normalRun = (await portal.evaluate(
      () => window.__AVIS_V11_RUN__,
    )) as EngineRun;
    assert.equal(normalRun.summary.filesDownloadedCompleted, 3);
    assert.equal(normalRun.summary.readMarkedTotal, 3);
    assert.equal(normalRun.summary.intDocExamineReadMarked, 1);
    assert.equal(normalRun.summary.outcome, "success");
    const nativeDownloads = await browserDownloads();
    assert.equal(nativeDownloads.length, 3);
    assert.deepEqual(
      nativeDownloads.map((download) => download.state),
      ["complete", "complete", "complete"],
    );
    assert(nativeDownloads.every((item) => item.byExtensionId === extensionId));
    for (const task of normalRun.results)
      for (const file of task.files) {
        const saved = nativeDownloads.find(
          (item) => item.id === file.downloadId,
        );
        assert(saved);
        assert.equal(basename(saved.filename), file.fileName);
        assert.equal(
          readFileSync(saved.filename, "utf8"),
          pdfDocument(file.fileId ?? ""),
        );
      }
    assert.equal(
      requests.some(
        (request) =>
          request.path.includes("task-4") || request.path.includes("future"),
      ),
      false,
    );
    assert.deepEqual(
      requests
        .filter((request) => request.method !== "GET")
        .map((request) => request.method),
      ["PUT", "PUT", "POST", "POST"],
    );
    await popup.waitForFunction(
      () => !(document.querySelector("#start") as HTMLButtonElement).disabled,
    );

    // Same native popup that launched processing can stop it while HTTP is pending.
    const reset = async (type: TaskType) => {
      downloaded.clear();
      read.clear();
      requests.length = 0;
      const task = tasks.find((task) => task.taskType === type);
      assert(task);
      await portal.evaluate((html) => {
        const tbody = document.querySelector("tbody");
        if (!tbody) throw new Error("Missing fixture table");
        tbody.innerHTML = html;
        window.__AVIS_V11_RUN__ = undefined;
      }, row(task));
      return task;
    };
    const htmlTask = await reset("ExamineDoc");
    heldFile = null;
    htmlAttachment = true;
    await popup.locator("#start").click();
    await portal.waitForFunction(
      () => window.__AVIS_V11_RUN__?.summary.outcome === "success",
      undefined,
      { timeout: 15_000 },
    );
    const htmlRun = (await portal.evaluate(
      () => window.__AVIS_V11_RUN__,
    )) as EngineRun;
    assert.equal(htmlRun.summary.filesDownloadedCompleted, 1);
    assert.equal(htmlRun.summary.examineDocReadMarked, 1);
    assert.equal(htmlRun.results[0]?.files[0]?.verification?.type, "HTML");
    const htmlSaved = (await browserDownloads()).find(
      (item) => item.id === htmlRun.results[0]?.files[0]?.downloadId,
    );
    assert(htmlSaved);
    assert.equal(htmlSaved.state, "complete");
    assert.equal(basename(htmlSaved.filename), htmlTask.fileId + ".htm");
    assert.equal(readFileSync(htmlSaved.filename, "utf8"), htmlBody);
    assert.deepEqual(
      requests.filter((request) => request.method !== "GET"),
      [
        {
          method: "POST",
          path:
            "/api/karg/public/v1/incoming/tasks/exec/" +
            htmlTask.taskId +
            "/markAsRead",
        },
      ],
    );
    await popup.waitForFunction(
      () => !(document.querySelector("#start") as HTMLButtonElement).disabled,
    );
    htmlAttachment = false;
    const formatRuns: EngineRun[] = [];
    for (const fixture of [
      {
        suffix: ".json",
        contentType: "application/json",
        body: '\uFEFF{"error":"documented example","label":"Ərizə"}',
      },
      {
        suffix: ".htm",
        contentType: "text/html",
        body: Buffer.from("\uFEFF" + htmlBody, "utf16le"),
      },
      { suffix: ".csv", contentType: "text/csv", body: "PK,AZ\r\n1,2" },
      {
        suffix: ".xls",
        contentType: "text/html",
        body: '<html xmlns:x="urn:schemas-microsoft-com:office:excel"><body><table><tr><td>1</td></tr></table></body></html>',
      },
    ]) {
      const formatTask = await reset("ExamineDoc");
      heldFile = null;
      formatAttachment = fixture;
      await popup.locator("#start").click();
      await portal.waitForFunction(
        () => window.__AVIS_V11_RUN__?.summary.outcome === "success",
        undefined,
        { timeout: 15_000 },
      );
      const run = (await portal.evaluate(
        () => window.__AVIS_V11_RUN__,
      )) as EngineRun;
      assert.equal(run.summary.filesDownloadedCompleted, 1);
      assert.equal(run.summary.examineDocReadMarked, 1);
      const saved = (await browserDownloads()).find(
        (item) => item.id === run.results[0]?.files[0]?.downloadId,
      );
      assert(saved);
      assert.equal(saved.state, "complete");
      assert(
        basename(saved.filename).endsWith(fixture.suffix),
        `Unexpected saved name ${basename(saved.filename)} for ${fixture.suffix}`,
      );
      assert.deepEqual(readFileSync(saved.filename), Buffer.from(fixture.body));
      assert.deepEqual(
        requests.filter((request) => request.method !== "GET"),
        [
          {
            method: "POST",
            path:
              "/api/karg/public/v1/incoming/tasks/exec/" +
              formatTask.taskId +
              "/markAsRead",
          },
        ],
      );
      formatRuns.push(run);
      await popup.waitForFunction(
        () => !(document.querySelector("#start") as HTMLButtonElement).disabled,
      );
    }
    formatAttachment = null;
    const failedTask = await reset("ExamineDoc");
    const followingTask = tasks.find(
      (task) => task.taskType === "IntDocExamine",
    )!;
    await portal.evaluate((html) => {
      document.querySelector("tbody")!.innerHTML = html;
    }, row(failedTask) + row(followingTask));
    failedFile = failedTask.fileId;
    await popup.locator("#start").click();
    await portal.waitForFunction(
      () => window.__AVIS_V11_RUN__?.summary.completedWithErrors === true,
      undefined,
      { timeout: 15_000 },
    );
    const continuedRun = (await portal.evaluate(
      () => window.__AVIS_V11_RUN__,
    )) as EngineRun;
    assert.equal(continuedRun.summary.processedTasks, 2);
    assert.equal(continuedRun.summary.readMarkedTotal, 1);
    assert.equal(continuedRun.summary.taskErrors, 1);
    assert.equal(continuedRun.summary.haltedOnTask, null);
    assert.deepEqual(
      continuedRun.results.map((task) => task.status),
      ["DOWNLOAD_INCOMPLETE", "READ_MARKED"],
    );
    assert(
      requests
        .filter((request) => request.method !== "GET")
        .every((request) => request.path.includes(followingTask.taskId)),
    );
    await popup
      .locator(".status.error")
      .filter({ hasText: "Emal xətalarla tamamlandı" })
      .waitFor();
    await popup.waitForFunction(
      () => !(document.querySelector("#start") as HTMLButtonElement).disabled,
    );
    failedFile = null;
    const outgoing = await reset("OutDocExamine");
    heldFile = null;
    await popup.locator("#start").click();
    await portal.waitForFunction(
      () => window.__AVIS_V11_RUN__?.summary.outcome === "success",
      undefined,
      { timeout: 15_000 },
    );
    const outgoingRun = (await portal.evaluate(
      () => window.__AVIS_V11_RUN__,
    )) as EngineRun;
    assert.equal(outgoingRun.summary.outDocExamineReadMarked, 1);
    assert.equal(outgoingRun.results[0]?.readConfirmation?.confirmed, true);
    assert.deepEqual(
      requests.filter((request) => request.method !== "GET"),
      [
        {
          method: "POST",
          path:
            "/api/outgoing/public/v1/tasks/acquaintance/" +
            outgoing.taskId +
            "/markAsRead",
        },
      ],
    );
    await popup.waitForFunction(
      () => !(document.querySelector("#start") as HTMLButtonElement).disabled,
    );
    const admin = await reset("AdminDocReview");
    heldFile = null;
    heldMutation =
      "/api/order/public/v1/tasks/review/downloaded/" + admin.taskNumber;
    mutationGate = gate();
    mutationReached = gate();
    await popup.locator("#start").click();
    await deadline(mutationReached.promise);
    await popup.waitForFunction(
      () => !(document.querySelector("#stop") as HTMLButtonElement).disabled,
    );
    await popup.locator("#stop").click();
    mutationGate.resolve();
    await portal.waitForFunction(
      () => window.__AVIS_V11_RUN__?.summary.outcome === "stopped",
      undefined,
      { timeout: 15_000 },
    );
    assert.equal(
      requests.some((request) => request.path.includes("/review/complete/")),
      false,
    );
    await popup.locator(".status.stopped").waitFor();

    // Dashboard uses native messaging and keeps stop available during its start.
    const examine = await reset("ExamineDoc");
    heldMutation = null;
    heldFile = examine.fileId;
    fileGate = gate();
    fileReached = gate();
    const dashboard = await context.newPage();
    await dashboard.goto(
      `chrome-extension://${extensionId}/dashboard.html?targetTabId=${targetTabId}`,
    );
    await dashboard.getByRole("button", { name: /Emalı başlat/ }).click();
    await deadline(fileReached.promise);
    await dashboard.waitForFunction(
      () =>
        !(document.querySelector(".button-stop") as HTMLButtonElement).disabled,
    );
    await dashboard
      .getByRole("button", { name: "Təhlükəsiz dayandır" })
      .click();
    fileGate.resolve();
    await portal.waitForFunction(
      () => window.__AVIS_V11_RUN__?.summary.outcome === "stopped",
      undefined,
      { timeout: 15_000 },
    );
    assert.equal(
      requests.some((request) => request.method === "POST"),
      false,
    );
    await dashboard.locator(".status-stopped").waitFor();

    // A real browser-level denial must not produce download/read confirmation.
    await reset("ExamineDoc");
    heldFile = null;
    const downloadCount = (await browserDownloads()).length;
    await downloadPolicy.send("Browser.setDownloadBehavior", {
      behavior: "deny",
    });
    await portal.evaluate(() => {
      const notice = document.createElement("section");
      notice.id = "avis-unknown-tasktype-notice";
      notice.textContent = "Previous unknown task warning";
      document.body.appendChild(notice);
    });
    await dashboard.getByRole("button", { name: /Emalı başlat/ }).click();
    await portal.waitForFunction(
      () => window.__AVIS_V11_RUN__?.summary.outcome === "error",
      undefined,
      { timeout: 20_000 },
    );
    const cancelled = (await portal.evaluate(
      () => window.__AVIS_V11_RUN__,
    )) as EngineRun;
    assert.equal(cancelled.summary.filesDownloadedCompleted, 0);
    assert.equal(cancelled.summary.readMarkedTotal, 0);
    const deniedDownloads = (await browserDownloads()).slice(downloadCount);
    assert(deniedDownloads.every((item) => item.state !== "complete"));
    assert.equal(
      requests.some((request) => request.method === "POST"),
      false,
    );
    assert.equal(
      await portal.locator("#avis-unknown-tasktype-notice").count(),
      0,
    );
    await dashboard.locator(".status-error").waitFor();
    await popup.locator(".status.error").waitFor();
    assert(cancelled.results[0]?.error?.includes(examine.fileId + ".pdf"));
    assert.notEqual(
      cancelled.results[0]?.error,
      "Bütün qoşmalar uğurla endirilmədi.",
    );
    await downloadPolicy.send("Browser.setDownloadBehavior", {
      behavior: "default",
    });
    await downloadPolicy.detach();

    // Synchronous setup failure is returned to the caller and remains in status.
    await reset("ExamineDoc");
    await portal.evaluate(() => {
      Object.defineProperty(crypto, "getRandomValues", {
        configurable: true,
        value: () => {
          throw new Error("Fixture request ID initialization failed");
        },
      });
    });
    const failure = await deadline(
      dashboard.evaluate(
        ({ targetTabId, settings }) =>
          chrome.runtime.sendMessage({
            type: "portal/start",
            targetTabId,
            settings,
          }),
        { targetTabId, settings },
      ),
    );
    assert.equal(failure.ok, false);
    assert.match(
      failure.error as string,
      /Fixture request ID initialization failed/,
    );
    const status = await dashboard.evaluate(
      (targetTabId) =>
        chrome.runtime.sendMessage({ type: "portal/status", targetTabId }),
      targetTabId,
    );
    assert.match(
      status.data.runError as string,
      /Fixture request ID initialization failed/,
    );
    assert.equal(status.data.running, false);
    await dashboard.locator(".status-error").waitFor();
    const malformed = await popup.evaluate(() =>
      chrome.runtime.sendMessage({ type: "portal/start", targetTabId: -1 }),
    );
    assert.equal(malformed.ok, false);
    const unauthorized = await worker.evaluate(async (targetTabId) => {
      const [reply] = await chrome.scripting.executeScript({
        target: { tabId: targetTabId },
        world: "ISOLATED",
        func: () => chrome.runtime.sendMessage({ type: "settings/get" }),
      });
      return reply?.result;
    }, targetTabId);
    assert.equal(unauthorized?.ok, false);
    assert.deepEqual(blocked, []);
    assert.deepEqual(browserErrors, []);
    const checks = {
      nativeMv3Loaded: true,
      productionHasNoHostPermission: true,
      launchReturnsBeforeCompletion: true,
      completedBrowserDownloads: normalRun.summary.filesDownloadedCompleted,
      pageDownloadClicksBlocked: true,
      nativeDownloadContentsVerified: true,
      htmlAttachmentSavedWithoutExecution: true,
      examineDocHtmlReadConfirmed: true,
      jsonDocumentSavedUnchanged: true,
      utf16HtmlSavedWithoutExecution: true,
      pkTextSavedWithoutArchiveError: true,
      officeHtmlExportSavedUnchanged: true,
      failedNotificationDoesNotBlockNext: true,
      configuredTaskLimitApplied: true,
      serverReadConfirmed: true,
      internalServerReadConfirmed: true,
      outgoingServerReadConfirmed: true,
      webpackNotRequired: true,
      popupStopsDuringMutation: true,
      dashboardStopsDuringFileRequest: true,
      cancelledDownloadNeverMarksRead: true,
      popupRefreshesCompletion: true,
      unknownNoticeCleared: true,
      taskFailuresShownAsErrors: true,
      startupFailureReturnedAndPersisted: true,
      malformedAndUnauthorizedMessagesRejected: true,
    };
    writeFileSync(
      resolve(evidence, "browser-report.json"),
      JSON.stringify(
        {
          checks,
          nativeApiBoundary:
            "Real scripting, storage, messaging and downloads; test copy grants AVIS host access in place of the toolbar activeTab gesture.",
          portalNetwork: "Every AVIS request fulfilled in memory.",
          normalRun,
          htmlRun,
          formatRuns,
          continuedRun,
          outgoingRun,
          cancelledRun: cancelled,
          browserErrors,
          blocked,
        },
        null,
        2,
      ) + "\n",
    );
    console.log(JSON.stringify(checks, null, 2));
  } finally {
    fileGate.resolve();
    mutationGate.resolve();
    await context?.close();
    const resolvedScratch = resolve(scratch);
    assert(
      resolvedScratch.startsWith(scratchRoot + sep) &&
        basename(resolvedScratch).startsWith("smoke-"),
    );
    rmSync(resolvedScratch, {
      recursive: true,
      force: true,
      maxRetries: 3,
      retryDelay: 100,
    });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.stack : String(error));
  process.exitCode = 1;
});
