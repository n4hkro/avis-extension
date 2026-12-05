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
import { type BrowserContext, chromium, type Page } from "playwright-core";

type AuditGlobals = typeof globalThis & {
  browser?: typeof chrome;
  __dashboardAudit?: {
    reached: boolean;
    release(): void;
    restore(): void;
  };
};

async function main() {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const evidence = resolve(root, "test-results/dashboard-audit");
  const scratchRoot = resolve(root, ".migration");
  mkdirSync(evidence, { recursive: true });
  mkdirSync(scratchRoot, { recursive: true });
  const scratch = mkdtempSync(resolve(scratchRoot, "dashboard-audit-"));
  const extension = resolve(scratch, "extension");
  cpSync(resolve(root, ".output/chrome-mv3"), extension, { recursive: true });
  const manifestPath = resolve(extension, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  assert.equal(manifest.host_permissions, undefined);
  // Only this disposable test copy substitutes for the toolbar activeTab gesture.
  manifest.host_permissions = ["https://avis2.taxes.gov.az/*"];
  writeFileSync(manifestPath, JSON.stringify(manifest));
  let context: BrowserContext | undefined;
  try {
    context = await chromium.launchPersistentContext(
      resolve(scratch, "profile"),
      {
        executablePath:
          process.env.AVIS_CHROMIUM_EXECUTABLE ?? chromium.executablePath(),
        channel: "chromium",
        headless: true,
        args: [
          "--disable-extensions-except=" + extension,
          "--load-extension=" + extension,
        ],
      },
    );
    const errors: string[] = [];
    const unexpectedRequests: string[] = [];
    context.on("weberror", (error) => errors.push(error.error().message));
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "chrome-extension:") return route.continue();
      if (
        url.origin === "https://avis2.taxes.gov.az" &&
        url.pathname === "/member/tasks"
      )
        return route.fulfill({
          contentType: "text/html",
          body: '<!doctype html><title>Empty task fixture</title><div class="vis-table vis-table-empty" data-testid="task-table"><div class="vis-table-body"><table><tbody><tr class="vis-table-placeholder"><td><div class="vis-empty">No tasks</div></td></tr></tbody></table></div></div>',
        });
      if (
        url.origin === "https://avis2.taxes.gov.az" &&
        url.pathname === "/favicon.ico"
      )
        return route.fulfill({ status: 204 });
      unexpectedRequests.push(route.request().method() + " " + url.pathname);
      return route.abort();
    });
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker", { timeout: 15_000 }));
    const portal = await context.newPage();
    await portal.goto("https://avis2.taxes.gov.az/member/tasks");
    await portal.evaluate(() =>
      localStorage.setItem("aztax-jwt", "eyJ0ZXN0.eyJ0ZXN0.c2lnbmF0dXJl"),
    );
    const targetTabId = await worker.evaluate(
      async () =>
        (await chrome.tabs.query({})).find(
          (tab) => tab.url === "https://avis2.taxes.gov.az/member/tasks",
        )?.id,
    );
    assert(targetTabId);
    const page = await context.newPage();
    await page.goto(
      `chrome-extension://${new URL(worker.url()).host}/dashboard.html?targetTabId=${targetTabId}`,
    );
    await page.locator(".button-primary:enabled").waitFor();
    await page.locator(".all-option input").uncheck();

    // Hold/fail storage in the disposable worker; model a lost status-message
    // response in the panel. All other calls use the real extension APIs.
    const instrument = (mode: "hold-save" | "fail-save") =>
      worker.evaluate((mode) => {
        const globals = globalThis as AuditGlobals;
        const api = globals.browser?.runtime?.id ? globals.browser : chrome;
        const set = api.storage.local.set;
        const execute = api.scripting.executeScript;
        let release!: () => void;
        const gate = new Promise<void>((resolve) => {
          release = resolve;
        });
        const state = {
          reached: false,
          release,
          restore() {
            api.storage.local.set = set;
            api.scripting.executeScript = execute;
          },
        };
        globals.__dashboardAudit = state;
        api.storage.local.set = (async (items: Record<string, unknown>) => {
          state.reached = true;
          if (mode === "fail-save")
            throw new Error("Fixture settings save failed");
          await gate;
          return (
            set as (items: Record<string, unknown>) => Promise<void>
          ).call(api.storage.local, items);
        }) as typeof set;
      }, mode);
    const restore = () =>
      worker.evaluate(() => {
        const state = (globalThis as AuditGlobals).__dashboardAudit;
        state?.release();
        state?.restore();
      });
    const checks: string[] = [];
    for (const button of [".button-quiet", ".button-primary"]) {
      await page.locator("#max-tasks").fill("3");
      await instrument("hold-save");
      try {
        await page.locator(button).click();
        await page.locator("#max-tasks:disabled").waitFor({ timeout: 5000 });
        assert.equal(await page.locator("input:disabled").count(), 7);
        assert.equal(
          await worker.evaluate(async () => {
            for (let attempt = 0; attempt < 100; attempt++) {
              if ((globalThis as AuditGlobals).__dashboardAudit?.reached)
                return true;
              await new Promise((resolve) => setTimeout(resolve, 25));
            }
            return false;
          }),
          true,
        );
      } finally {
        await restore();
      }
      await page.locator("#max-tasks:enabled").waitFor();
      assert.equal(await page.locator("#max-tasks").inputValue(), "3");
      await page.locator(".button-primary:enabled").waitFor();
      checks.push(
        button === ".button-quiet"
          ? "save-locks-controls"
          : "start-locks-controls",
      );
    }
    await portal.waitForFunction(
      () => window.__AVIS_V11_RUN__?.summary.outcome === "success",
    );

    await instrument("fail-save");
    try {
      await page.locator(".button-quiet").click();
      await page
        .getByText("Fixture settings save failed", { exact: true })
        .waitFor();
      await page.locator("#max-tasks:enabled").waitFor();
    } finally {
      await restore();
    }
    checks.push("failed-save-reenables-controls");
    await page.evaluate(() => {
      const globals = globalThis as AuditGlobals;
      const api = globals.browser?.runtime?.id ? globals.browser : chrome;
      const original = api.runtime.sendMessage;
      api.runtime.sendMessage = ((message: { type: string }) => {
        if (message.type === "portal/status")
          return Promise.reject(new Error("Fixture status unavailable"));
        return (original as (message: unknown) => Promise<unknown>).call(
          api.runtime,
          message,
        );
      }) as typeof original;
      globals.__dashboardAudit = {
        reached: false,
        release() {},
        restore() {
          api.runtime.sendMessage = original;
        },
      };
    });
    try {
      await page
        .getByText("Fixture status unavailable", { exact: true })
        .waitFor();
      assert.equal(
        await page
          .getByText("Fixture settings save failed", { exact: true })
          .count(),
        1,
      );
      assert.equal(await page.locator(".button-primary").isDisabled(), true);
    } finally {
      await page.evaluate(() =>
        (globalThis as AuditGlobals).__dashboardAudit?.restore(),
      );
    }
    await page
      .getByText("Fixture status unavailable", { exact: true })
      .waitFor({ state: "detached" });
    await page.locator(".button-primary:enabled").waitFor();
    assert.equal(
      await page
        .getByText("Fixture settings save failed", { exact: true })
        .count(),
      1,
    );
    checks.push("status-recovery-preserves-action-error");
    await page.locator(".button-quiet").click();
    await page
      .getByText("Parametrlər yadda saxlandı.", { exact: true })
      .waitFor();

    const layout = [];
    for (const width of [320, 360, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const measured = await page.evaluate(() => ({
        width: innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
      }));
      layout.push(measured);
      await page.screenshot({
        path: resolve(evidence, `dashboard-${width}.png`),
        fullPage: true,
      });
    }
    const measureContrast = (target: Page, selectors: string[]) =>
      target.evaluate((selectors) => {
        const rgb = (value: string) =>
          (value.match(/[\d.]+/g) ?? []).map(Number);
        const luminance = (values: number[]) =>
          values.slice(0, 3).reduce((sum, value, index) => {
            const channel = value / 255;
            return (
              sum +
              (channel <= 0.04045
                ? channel / 12.92
                : ((channel + 0.055) / 1.055) ** 2.4) *
                [0.2126, 0.7152, 0.0722][index]!
            );
          }, 0);
        return selectors.flatMap((selector) =>
          [...document.querySelectorAll<HTMLElement>(selector)].map(
            (element) => {
              const foreground = getComputedStyle(element).color;
              let background = "rgb(255, 255, 255)";
              for (
                let current: HTMLElement | null = element;
                current;
                current = current.parentElement
              ) {
                const color = getComputedStyle(current).backgroundColor;
                const components = rgb(color);
                if (components.length === 3 || components[3] === 1) {
                  background = color;
                  break;
                }
                if (components[3] !== 0)
                  throw new Error(
                    "Contrast fixture requires opaque backgrounds",
                  );
              }
              const a = luminance(rgb(foreground));
              const b = luminance(rgb(background));
              return {
                selector,
                foreground,
                background,
                ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
              };
            },
          ),
        );
      }, selectors);
    const contrast = await measureContrast(page, [
      ".eyebrow",
      ".step-number",
      ".target-copy span",
      ".task-list legend",
      ".input-with-suffix",
      ".help-text",
      ".status-card p",
      ".panel-safety > p:not(.eyebrow)",
      ".footer",
    ]);
    const keyboard: string[] = [];
    await page.locator("input").first().focus();
    for (let index = 0; index < 9; index++) {
      keyboard.push(
        await page.evaluate(() => {
          const element = document.activeElement as HTMLElement;
          return element.id || element.className || element.tagName;
        }),
      );
      await page.keyboard.press("Tab");
    }
    const samples: number[] = [];
    const cdp = await context.newCDPSession(page);
    await cdp.send("Performance.enable");
    await cdp.send("HeapProfiler.collectGarbage");
    const before = await cdp.send("Performance.getMetrics");
    for (let i = 0; i < 50; i++) {
      const started = performance.now();
      const reply: { ok: boolean } = await page.evaluate(
        (targetTabId) =>
          chrome.runtime.sendMessage({ type: "portal/status", targetTabId }),
        targetTabId,
      );
      assert.equal(reply.ok, true);
      samples.push(performance.now() - started);
    }
    await cdp.send("HeapProfiler.collectGarbage");
    const after = await cdp.send("Performance.getMetrics");
    await cdp.detach();
    samples.sort((a, b) => a - b);
    const performanceReport = {
      browser: context.browser()?.version(),
      samples: samples.length,
      p50Ms: samples[24],
      p95Ms: samples[47],
      maxMs: samples[49],
      sequentialMessagesPerSecond:
        50_000 / samples.reduce((sum, ms) => sum + ms, 0),
      pageHeapBefore: before.metrics.find(
        (metric) => metric.name === "JSHeapUsedSize",
      )?.value,
      pageHeapAfter: after.metrics.find(
        (metric) => metric.name === "JSHeapUsedSize",
      )?.value,
      scope:
        "Sequential native status messages against an empty local portal fixture; page heap only, not engine/worker peak memory or live server latency.",
    };
    const popup = await context.newPage();
    await popup.setViewportSize({ width: 360, height: 760 });
    await portal.bringToFront();
    await popup.goto(
      "chrome-extension://" + new URL(worker.url()).host + "/popup.html",
    );
    await popup.locator("#start:enabled").waitFor();
    const popupControls = () =>
      popup.locator("input").evaluateAll((inputs) =>
        inputs.map((input) => ({
          id: input.id,
          disabled: (input as HTMLInputElement).disabled,
        })),
      );
    const popupStarts = [];
    for (const allTasks of [false, true]) {
      await popup.locator("#allTasks").setChecked(allTasks);
      await instrument("hold-save");
      let pending: Awaited<ReturnType<typeof popupControls>>;
      try {
        await popup.locator("#start").click();
        assert.equal(
          await worker.evaluate(async () => {
            for (let attempt = 0; attempt < 100; attempt++) {
              if ((globalThis as AuditGlobals).__dashboardAudit?.reached)
                return true;
              await new Promise((resolve) => setTimeout(resolve, 25));
            }
            return false;
          }),
          true,
        );
        pending = await popupControls();
      } finally {
        await restore();
      }
      await popup.locator("#start:enabled").waitFor();
      popupStarts.push({
        allTasks,
        pending,
        settled: await popupControls(),
        engineMaxTasks: await portal.evaluate(
          () => window.__AVIS_EXTENSION_CONFIG__?.maxTasks,
        ),
      });
    }
    await popup.locator("#allTasks").uncheck();
    await instrument("fail-save");
    try {
      await popup.locator("#start").click();
      await popup
        .getByText("Fixture settings save failed", { exact: true })
        .waitFor();
      await popup.locator("#start:enabled").waitFor();
    } finally {
      await restore();
    }
    const popupAfterFailure = await popupControls();
    const popupContrast = await measureContrast(popup, [
      ".header p",
      ".section-title",
      ".check",
      ".field-row label",
      ".hint",
      ".status",
      ".footnote",
      ".primary",
      ".dashboard-link",
    ]);
    await popup.screenshot({
      path: resolve(evidence, "popup-360.png"),
      fullPage: true,
    });
    writeFileSync(
      resolve(evidence, "report.json"),
      JSON.stringify(
        {
          checks,
          layout,
          contrast,
          keyboard,
          performance: performanceReport,
          popupStarts,
          popupAfterFailure,
          popupContrast,
          errors,
          unexpectedRequests,
        },
        null,
        2,
      ) + "\n",
    );
    assert(
      layout.every((item) => item.scrollWidth <= item.width),
      "Dashboard must fit the viewport",
    );
    assert(
      contrast.every((item) => item.ratio >= 4.5),
      "Small dashboard text must have contrast >= 4.5:1",
    );
    assert(
      keyboard.includes("max-tasks") &&
        keyboard.includes("interval") &&
        keyboard.includes("button button-quiet") &&
        keyboard.includes("button button-primary"),
      "Keyboard must reach settings and actions",
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(unexpectedRequests, []);
    const popupFailures: string[] = [];
    if (
      !popupStarts.every(
        (start) =>
          start.pending.length === 7 &&
          start.pending.every((input) => input.disabled),
      )
    )
      popupFailures.push(
        "Popup settings must be locked until start acknowledgement",
      );
    if (
      !popupStarts.every((start) =>
        start.settled.every(
          (input) =>
            input.disabled === (start.allTasks && input.id === "maxTasks"),
        ),
      )
    )
      popupFailures.push(
        "Popup settings must unlock after start acknowledgement",
      );
    if (
      !popupStarts.every(
        (start) => start.engineMaxTasks === (start.allTasks ? 0 : 3),
      )
    )
      popupFailures.push("Popup start must use the selected task limit");
    if (!popupAfterFailure.every((input) => !input.disabled))
      popupFailures.push("Popup settings must unlock after a rejected start");
    if (!popupContrast.every((item) => item.ratio >= 4.5))
      popupFailures.push("Small popup text must have contrast >= 4.5:1");
    assert.deepEqual(popupFailures, []);
    console.log(
      JSON.stringify(
        {
          checks,
          responsiveWidths: layout.map((item) => item.width),
          minimumContrast: Math.min(...contrast.map((item) => item.ratio)),
          popupStartControlsChecked: true,
          popupMinimumContrast: Math.min(
            ...popupContrast.map((item) => item.ratio),
          ),
          performance: performanceReport,
          browserErrors: errors,
        },
        null,
        2,
      ),
    );
  } finally {
    await context?.close();
    assert(
      resolve(scratch).startsWith(scratchRoot + sep) &&
        basename(scratch).startsWith("dashboard-audit-"),
    );
    rmSync(scratch, {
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
