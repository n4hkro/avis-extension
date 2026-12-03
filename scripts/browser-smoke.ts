import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { type BrowserContext, chromium, type Page } from "playwright-core";
import type { EngineRun } from "../src/features/task-processing/engine-types.ts";

interface SerializedInjection {
  target: { tabId: number };
  world: string;
  files?: string[];
  func?: string;
  args?: unknown[];
}

const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, ".output/chrome-mv3");
const fixtures = resolve(root, "tests/fixtures/upstream");
const evidence = resolve(root, "test-results");
const scratch = resolve(root, ".migration");

async function main() {
  const originalManifest = JSON.parse(
    readFileSync(resolve(fixtures, "manifest.json"), "utf8"),
  ) as Record<string, unknown>;
  const builtManifest = JSON.parse(
    readFileSync(resolve(output, "manifest.json"), "utf8"),
  ) as Record<string, unknown>;
  const source = JSON.parse(
    readFileSync(resolve(fixtures, "source.json"), "utf8"),
  ) as { commit: string };
  for (const [key, value] of Object.entries(originalManifest)) {
    assert.deepEqual(
      builtManifest[key],
      value,
      "Upstream manifest field changed: " + key,
    );
  }
  assert.equal("host_permissions" in builtManifest, false);
  for (const file of [
    "console.js",
    "tasktype-badges.js",
    "popup.html",
    "dashboard.html",
    "background.js",
  ]) {
    assert(existsSync(resolve(output, file)), "Missing entrypoint: " + file);
  }
  mkdirSync(evidence, { recursive: true });
  mkdirSync(scratch, { recursive: true });
  const profile = mkdtempSync(resolve(scratch, "browser-profile-"));
  const server = createServer((request, response) => {
    try {
      const pathname = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
      if (pathname === "/favicon.ico") {
        response.writeHead(204).end();
        return;
      }
      const originals: Record<string, string> = {
        "/original/popup.html": "popup.html",
        "/original/popup.css": "popup.css",
        "/original/popup.js": "popup.js.txt",
      };
      const original = originals[pathname];
      const path = original
        ? resolve(fixtures, original)
        : resolve(output, "." + pathname);
      if (!original && !path.startsWith(output + sep))
        throw new Error("Invalid asset path");
      const mime: Record<string, string> = {
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
      };
      response.writeHead(200, {
        "content-type":
          mime[original === "popup.js.txt" ? ".js" : extname(path)] ??
          "application/octet-stream",
      });
      response.end(readFileSync(path));
    } catch {
      response.writeHead(404).end();
    }
  });
  let context: BrowserContext | undefined;
  try {
    await new Promise<void>((accept, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", accept);
    });
    const address = server.address();
    assert(address && typeof address !== "string");
    const previewOrigin = "http://127.0.0.1:" + address.port;
    const executablePath =
      process.env.AVIS_CHROMIUM_EXECUTABLE ?? chromium.executablePath();
    assert(
      existsSync(executablePath),
      "Install Chromium: npx playwright-core install chromium",
    );
    context = await chromium.launchPersistentContext(profile, {
      executablePath,
      channel: "chromium",
      headless: true,
      acceptDownloads: true,
      viewport: { width: 360, height: 720 },
      deviceScaleFactor: 1,
      args: [
        "--disable-extensions-except=" + output,
        "--load-extension=" + output,
      ],
    });
    const browserErrors: string[] = [];
    context.on("weberror", (error) =>
      browserErrors.push(error.error().message),
    );
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker", { timeout: 15000 }));
    const extensionId = new URL(worker.url()).host;
    const nativeManifest = await worker.evaluate(() =>
      chrome.runtime.getManifest(),
    );
    assert.equal(nativeManifest.name, builtManifest.name);
    assert.equal(nativeManifest.action?.default_popup, "popup.html");

    const tasks = [
      "AdminDocReview",
      "ExamineDoc",
      "IntDocExamine",
      "OutDocExamine",
    ].map((taskType, index) => ({
      taskType,
      taskId: "fixture-task-" + (index + 1),
      documentId: "fixture-doc-" + (index + 1),
      taskNumber: "fixture-number-" + (index + 1),
      fileId: "fixture-file-" + (index + 1),
    }));
    const downloaded = new Set<string>();
    const read = new Set<string>();
    const requests: { method: string; path: string; body: string | null }[] =
      [];
    const blockedRequests: string[] = [];
    const rows = tasks
      .map(
        (task) =>
          '<tr data-row-key="' +
          [task.taskType, task.documentId, task.taskId, "NEW"].join("#") +
          '"><td class="ant-table-selection-column"><input type="checkbox"></td><td data-testid="name-' +
          task.taskId +
          '">' +
          task.taskType +
          " fixture</td></tr>",
      )
      .join("");
    const portalHtml =
      "<!doctype html><html><head><title>AVIS isolated fixture</title></head><body><table><tbody>" +
      rows +
      '<tr data-row-key="FutureTask#future-doc#future-task#NEW"><td>Unknown fixture</td></tr></tbody></table></body></html>';
    await context.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (
        url.origin === previewOrigin ||
        url.protocol === "chrome-extension:"
      ) {
        await route.continue();
        return;
      }
      if (url.origin !== "https://avis2.taxes.gov.az") {
        blockedRequests.push(request.url());
        await route.abort();
        return;
      }
      if (url.pathname === "/member/tasks") {
        await route.fulfill({
          contentType: "text/html; charset=utf-8",
          body: portalHtml,
        });
        return;
      }
      if (url.pathname === "/favicon.ico") {
        await route.fulfill({ status: 204 });
        return;
      }
      const method = request.method();
      const path = url.pathname;
      requests.push({
        method,
        path: path + url.search,
        body: request.postData(),
      });
      const json = async (value: unknown) =>
        route.fulfill({
          contentType: "application/json",
          body: JSON.stringify(value),
        });
      for (const task of tasks) {
        if (
          method === "GET" &&
          path === "/api/task-management/public/v1/task/" + task.taskId
        ) {
          await json({
            task: {
              taskNumber: task.taskNumber,
              status: read.has(task.taskId) ? "READ" : "NEW",
              isNew: !read.has(task.taskId),
              lastAction: { code: "FIXTURE", actionTs: "2026-12-03T16:00:00Z" },
            },
          });
          return;
        }
        if (
          method === "GET" &&
          path ===
            "/api/order/public/v1/tasks/adminDocReview/" +
              task.taskNumber +
              "/actions"
        ) {
          await json({ reviewComplete: true, sendForReaders: true });
          return;
        }
        const statuses: Record<string, string> = {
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
        if (method === "GET" && path === statuses[task.taskType]) {
          await json({
            ...(task.taskType === "OutDocExamine"
              ? { isDownloaded: downloaded.has(task.taskId) }
              : { downloaded: downloaded.has(task.taskId) }),
            isRead: read.has(task.taskId),
            task: {
              status: read.has(task.taskId) ? "READ" : "NEW",
              type: task.taskType,
            },
          });
          return;
        }
        const attachments: Record<string, string> = {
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
        if (method === "GET" && path === attachments[task.taskType]) {
          const files = [
            {
              fileId: task.fileId,
              name: task.fileId + ".pdf",
              main: true,
              attachmentType: "MAIN_SIGN",
            },
          ];
          await json(
            task.taskType === "AdminDocReview"
              ? files
              : { attachmentFiles: files },
          );
          return;
        }
        if (
          method === "GET" &&
          path === "/api/file-storage/public/v2/file" &&
          url.searchParams.get("fileId") === task.fileId
        ) {
          if (task.taskType !== "AdminDocReview") downloaded.add(task.taskId);
          await route.fulfill({
            contentType: "application/pdf",
            body: "%PDF-1.7\nBrowser fixture " + task.fileId,
          });
          return;
        }
        if (
          method === "PUT" &&
          path ===
            "/api/order/public/v1/tasks/review/downloaded/" + task.taskNumber
        ) {
          downloaded.add(task.taskId);
          await route.fulfill({ status: 204 });
          return;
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
                "/markAsRead")
        ) {
          read.add(task.taskId);
          await route.fulfill({ status: 204 });
          return;
        }
      }
      browserErrors.push("Unexpected route: " + method + " " + path);
      await route.fulfill({ status: 500, body: "Unmocked fixture route" });
    });
    const portal = await context.newPage();
    const downloads: string[] = [];
    portal.on("download", (download) =>
      downloads.push(download.suggestedFilename()),
    );
    await portal.goto("https://avis2.taxes.gov.az/member/tasks");
    await portal.evaluate(() => {
      localStorage.setItem("aztax-jwt", "eyJ0ZXN0.eyJ0ZXN0.c2lnbmF0dXJl");
      let id = 0;
      const chunks: unknown[] = [];
      Object.defineProperty(chunks, "push", {
        value(
          payload: [
            unknown,
            unknown,
            (runtime: (moduleId: number) => unknown) => void,
          ],
        ) {
          payload[2]((moduleId) => {
            if (moduleId !== 90205) throw new Error("Unknown fixture module");
            return { _3: () => "browser-fixture-" + ++id };
          });
          return 1;
        },
      });
      (window as unknown as Record<string, unknown>).webpackChunkavisFixture =
        chunks;
    });

    // Chrome APIs for these preview pages are emulated. Bundled files, DOM,
    // portal fetches, crypto and downloads run inside the actual browser.
    const preparePopup = async (page: Page) => {
      await page.exposeFunction(
        "__avisFixtureExecuteScript",
        async (injection: SerializedInjection) => {
          assert.equal(injection.target.tabId, 41);
          assert.equal(injection.world, "MAIN");
          if (injection.files) {
            for (const file of injection.files) {
              assert(["console.js", "tasktype-badges.js"].includes(file));
              // Like chrome.scripting.executeScript, await the file's returned
              // Promise, rather than only waiting for a script element to load.
              await portal.evaluate(
                readFileSync(resolve(output, file), "utf8"),
              );
            }
            return null;
          }
          assert(injection.func);
          return portal.evaluate(
            "(" +
              injection.func +
              ")(..." +
              JSON.stringify(injection.args ?? []) +
              ")",
          );
        },
      );
      await page.addInitScript(() => {
        const stored: Record<string, unknown> = {};
        interface Invocation {
          target: { tabId: number };
          world: string;
          files?: string[];
          func?: (...args: unknown[]) => unknown;
          args?: unknown[];
        }
        const bridge = window as unknown as {
          __avisFixtureExecuteScript(value: unknown): Promise<unknown>;
        };
        Object.assign(window, {
          chrome: {
            tabs: {
              query: async () => [
                { id: 41, url: "https://avis2.taxes.gov.az/member/tasks" },
              ],
            },
            storage: {
              local: {
                get: async () => ({ ...stored }),
                set: async (value: Record<string, unknown>) => {
                  Object.assign(stored, value);
                },
              },
            },
            scripting: {
              executeScript: async (value: Invocation) => [
                {
                  result: await bridge.__avisFixtureExecuteScript({
                    ...value,
                    func: value.func?.toString(),
                  }),
                },
              ],
            },
          },
        });
      });
    };
    const originalPopup = await context.newPage();
    const migratedPopup = await context.newPage();
    await preparePopup(originalPopup);
    await preparePopup(migratedPopup);
    await originalPopup.goto(previewOrigin + "/original/popup.html");
    await migratedPopup.goto(previewOrigin + "/popup.html");
    for (const popup of [originalPopup, migratedPopup]) {
      await popup.waitForFunction(() =>
        document
          .querySelector("#status")
          ?.textContent?.includes("Portal hazırdır"),
      );
      await popup.evaluate(() => document.fonts.ready);
    }
    await originalPopup.bringToFront();
    const originalPng = await originalPopup.screenshot({
      path: resolve(evidence, "popup-original.png"),
      fullPage: true,
    });
    await migratedPopup.bringToFront();
    const migratedPng = await migratedPopup.screenshot({
      path: resolve(evidence, "popup-typescript.png"),
      fullPage: true,
    });
    assert(
      originalPng.equals(migratedPng),
      "Popup screenshots differ; inspect test-results/popup-*.png.",
    );
    const popupPngSha256 = createHash("sha256")
      .update(migratedPng)
      .digest("hex");

    await migratedPopup.locator("#allTasks").uncheck();
    await migratedPopup.locator("#maxTasks").fill("3");
    await migratedPopup.locator("#interval").fill("0.1");
    await migratedPopup.locator("#start").click();
    await portal.waitForFunction(
      () =>
        window.__AVIS_EXTENSION_RUNNING__ === false &&
        window.__AVIS_V11_RUN__?.summary.processedTasks === 3,
      undefined,
      { timeout: 20000 },
    );
    const run = (await portal.evaluate(
      () => window.__AVIS_V11_RUN__,
    )) as EngineRun;
    assert.equal(run.summary.filesDownloadedTriggered, 3);
    assert.equal(run.summary.fileErrors, 0);
    assert.equal(run.summary.readMarkedTotal, 2);
    assert.equal(run.summary.skippedUnknownTaskCount, 1);
    assert.equal(run.config.MAX_TASKS, 3);
    assert.deepEqual(run.config.TASK_TYPE_FILTERS, [
      "AdminDocReview",
      "ExamineDoc",
      "IntDocExamine",
      "OutDocExamine",
    ]);
    assert.deepEqual(
      run.results.map((task) => task.taskType),
      ["AdminDocReview", "ExamineDoc", "IntDocExamine"],
    );
    assert.equal(downloads.length, 3);
    assert.equal(
      requests.some((request) => request.path.includes("fixture-task-4")),
      false,
      "Task 4 must not be queried after the selected three-task limit.",
    );
    assert.equal(await portal.locator(".avis-tasktype-badge").count(), 5);
    assert.equal(
      await portal.locator("#avis-unknown-tasktype-notice").count(),
      1,
    );
    assert.equal(
      requests.some((request) => request.path.includes("future")),
      false,
    );
    assert.deepEqual(
      requests
        .filter((request) => request.method !== "GET")
        .map((request) => request.method),
      ["PUT", "PUT", "POST"],
    );
    assert.deepEqual(
      await portal.evaluate(() => window.__AVIS_EXTENSION_CONFIG__),
      {
        taskTypes: [
          "AdminDocReview",
          "ExamineDoc",
          "IntDocExamine",
          "OutDocExamine",
        ],
        maxTasks: 3,
        intervalMs: 100,
      },
    );
    assert.equal(
      await portal.evaluate(() => typeof window.console.log),
      "function",
    );
    await migratedPopup.waitForFunction(() =>
      document
        .querySelector("#status")
        ?.textContent?.includes("Emal başladıldı"),
    );
    await migratedPopup.locator("#stop").click();
    assert.equal(
      await portal.evaluate(() => window.__AVIS_EXTENSION_STOP__),
      true,
    );

    // Verify the preserved dashboard using real extension messaging and storage.
    await portal.bringToFront();
    const portalTabId = await worker.evaluate(async () => {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      return tab?.id;
    });
    assert(portalTabId !== undefined);
    const dashboard = await context.newPage();
    await dashboard.goto(
      "chrome-extension://" +
        extensionId +
        "/dashboard.html?targetTabId=" +
        portalTabId,
    );
    await dashboard.getByRole("heading", { name: "İdarə paneli" }).waitFor();
    await dashboard
      .getByRole("button", { name: "Parametrləri yadda saxla" })
      .click();
    await dashboard
      .getByText("Parametrlər yadda saxlandı.", { exact: true })
      .waitFor();
    const malformed = (await dashboard.evaluate(() =>
      chrome.runtime.sendMessage({ type: "portal/start", targetTabId: -1 }),
    )) as { ok: boolean };
    assert.equal(malformed.ok, false);
    const nativePopup = await context.newPage();
    await nativePopup.goto("chrome-extension://" + extensionId + "/popup.html");
    const unauthorized = (await nativePopup.evaluate(() =>
      chrome.runtime.sendMessage({ type: "settings/get" }),
    )) as { ok: boolean };
    assert.equal(unauthorized.ok, false);
    assert.deepEqual(browserErrors, []);
    assert.deepEqual(blockedRequests, []);
    const checks = {
      originalManifestPreserved: true,
      nativeMv3Loaded: true,
      popupPixelsIdentical: true,
      popupPngSha256,
      configuredTaskLimitApplied: run.summary.processedTasks === 3,
      realBrowserDownloads: downloads.length,
      originalReadMutationOrderPreserved: true,
      unknownTasksNotQueried: true,
      dashboardAndWorkerMessaging: true,
      malformedAndUnauthorizedMessagesRejected: true,
    };
    const report = {
      sourceCommit: source.commit,
      browser: await portal.evaluate(() => navigator.userAgent),
      checks,
      portalNetwork:
        "All AVIS routes fulfilled in memory; no live portal requests.",
      popupBrowserApiBoundary:
        "Emulated; native MV3, dashboard and worker tested separately.",
      browserErrors,
      blockedRequests,
      downloads,
      requests,
      run,
    };
    writeFileSync(
      resolve(evidence, "browser-report.json"),
      JSON.stringify(report, null, 2) + "\n",
    );
    console.log(
      JSON.stringify(
        {
          sourceCommit: source.commit,
          checks,
          requests: requests.length,
          summary: run.summary,
        },
        null,
        2,
      ),
    );
  } finally {
    await context?.close();
    await new Promise<void>((accept) => server.close(() => accept()));
    const resolvedProfile = resolve(profile);
    assert(
      resolvedProfile.startsWith(scratch + sep) &&
        resolvedProfile.split(sep).pop()?.startsWith("browser-profile-"),
    );
    rmSync(resolvedProfile, {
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
