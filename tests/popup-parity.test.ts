import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  ProcessingSettingsSchema,
} from "../src/features/task-processing/settings";
import { type PopupAction, runPopup } from "./helpers/popup-harness";

describe("popup processing controls", () => {
  it.each([
    { allTasks: false, startError: undefined },
    { allTasks: true, startError: undefined },
    { allTasks: false, startError: "Fixture start rejected" },
  ])("locks settings until a pending start settles: %j", async (fixture) => {
    const settings = {
      ...DEFAULT_SETTINGS,
      allTasks: fixture.allTasks,
      maxTasks: 3,
    };
    const result = await runPopup(
      { ...fixture, storedSettings: settings, deferStart: true },
      [
        { type: "click", id: "start" },
        { type: "tick" },
        { type: "release-start" },
      ],
    );
    for (const pending of result.steps.slice(0, 2)) {
      expect(pending.controls).toHaveLength(7);
      expect(
        pending.controls.every(
          (input: { disabled: boolean }) => input.disabled,
        ),
      ).toBe(true);
    }
    for (const input of result.final.controls) {
      expect(input.disabled).toBe(input.id === "maxTasks" && fixture.allTasks);
    }
    expect(result.final.calls).toContainEqual({
      type: "portal/start",
      targetTabId: 41,
      settings,
    });
    expect(result.final.page.running).toBe(!fixture.startError);
    if (fixture.startError)
      expect(result.final.status.text).toBe(fixture.startError);
    else
      expect(result.final.buttons).toContainEqual({
        id: "stop",
        disabled: false,
      });
  });

  it("uses the Promise browser namespace when native chrome uses MV2 callbacks (current 4)", async () => {
    const result = await runPopup({ callbackChrome: true }, [
      { type: "click", id: "start" },
    ]);
    expect(result.final.page.running).toBe(true);
    expect(result.final.status.text).toContain("Emal davam edir");
  });
  it("keeps start blocked after a settings read failure across successful polls (current 6)", async () => {
    const result = await runPopup({ storageReadError: true }, [
      { type: "tick" },
      { type: "tick" },
      { type: "click", id: "start" },
    ]);
    expect(result.final.buttons).toContainEqual({
      id: "start",
      disabled: true,
    });
    expect(
      result.final.calls.some((call) => call.type === "portal/start"),
    ).toBe(false);
    expect(result.final.status.text).toContain("storage read failed");
  });
  it("keeps stop usable when settings cannot load for an existing run (current 6)", async () => {
    const result = await runPopup({ storageReadError: true, running: true }, [
      { type: "tick" },
      { type: "click", id: "stop" },
    ]);
    expect(result.final.calls).toContainEqual({
      type: "portal/stop",
      targetTabId: 41,
      documentKey: "00000000-0000-4000-8000-000000000041",
      runKey: "00000000-0000-4000-8000-000000000042",
    });
    expect(result.final.page.stop).toBe(true);
  });
  it("can reopen on a non-tasks AVIS route and stop an existing SPA run (current 5)", async () => {
    const result = await runPopup(
      { pageUrl: "https://avis2.taxes.gov.az/member/home", running: true },
      [{ type: "click", id: "stop" }],
    );
    expect(result.initial.buttons).toContainEqual({
      id: "start",
      disabled: true,
    });
    expect(result.initial.buttons).toContainEqual({
      id: "stop",
      disabled: false,
    });
    expect(result.final.page.stop).toBe(true);
  });
  it("preserves a local validation error across polling until a field changes (current 22)", async () => {
    const actions: PopupAction[] = [
      { type: "tasks", selected: [] },
      { type: "click", id: "start" },
      { type: "tick" },
    ];
    const failed = await runPopup({}, actions);
    expect(failed.final.status.className).toBe("status error");
    expect(failed.final.status.text).toContain("Ən azı bir");
    const changed = await runPopup({}, [
      ...actions,
      { type: "input", id: "interval", value: "2" },
    ]);
    expect(changed.final.status.className).toBe("status");
  });
  it("loads settings and is ready only on an authenticated AVIS task page", async () => {
    const result = await runPopup();
    expect(result.initial.status.text).toContain("Portal hazırdır");
    expect(result.initial.buttons).toContainEqual({
      id: "start",
      disabled: false,
    });
    expect(result.initial.buttons).toContainEqual({
      id: "stop",
      disabled: true,
    });
  });

  it.each([
    { token: null },
    { token: "not-a-jwt" },
    { pageUrl: "https://avis2.taxes.gov.az/member/home" },
    { pageUrl: "https://example.invalid/member/tasks" },
    { pageUrl: "https://avis2.taxes.gov.az/member/tasks-other" },
    { pageUrl: "http://avis2.taxes.gov.az/member/tasks" },
    { noTab: true },
    { tabId: null },
    { tabUrl: null },
  ])("blocks invalid tabs and sessions: %j", async (fixture) => {
    const result = await runPopup(fixture, [{ type: "click", id: "start" }]);
    expect(result.final.status.className).toBe("status error");
    expect(result.final.buttons).toContainEqual({
      id: "start",
      disabled: true,
    });
    expect(
      result.final.calls.some((call) => call.type === "portal/start"),
    ).toBe(false);
  });

  it("returns from launch while processing, with stop enabled", async () => {
    const result = await runPopup({}, [{ type: "click", id: "start" }]);
    expect(result.final.page.running).toBe(true);
    expect(result.final.buttons).toContainEqual({
      id: "stop",
      disabled: false,
    });
    expect(result.final.status.text).toContain("Emal davam edir");
  });

  it("keeps the target tab and sends stop while processing", async () => {
    const result = await runPopup({ running: true }, [
      { type: "click", id: "stop" },
    ]);
    expect(result.final.calls).toContainEqual({
      type: "portal/stop",
      targetTabId: 41,
      documentKey: "00000000-0000-4000-8000-000000000041",
      runKey: "00000000-0000-4000-8000-000000000042",
    });
    expect(result.final.page.stop).toBe(true);
    expect(result.final.buttons).toContainEqual({ id: "stop", disabled: true });
  });

  it("restores stop after a failed stop request", async () => {
    const result = await runPopup({ running: true, stopError: "Stop failed" }, [
      { type: "click", id: "stop" },
    ]);
    expect(result.final.status.text).toBe("Stop failed");
    expect(result.final.buttons).toContainEqual({
      id: "stop",
      disabled: false,
    });
  });

  it("refreshes completion and enables start again", async () => {
    const result = await runPopup({ running: true }, [
      {
        type: "page",
        values: {
          __AVIS_EXTENSION_RUNNING__: false,
          __AVIS_EXTENSION_STATE__: {
            summary: {
              outcome: "success",
              processedTasks: 1,
              filesDownloadedCompleted: 1,
            },
          },
        },
      },
    ]);
    expect(result.final.buttons).toContainEqual({
      id: "start",
      disabled: false,
    });
    expect(result.final.buttons).toContainEqual({ id: "stop", disabled: true });
    expect(result.final.status.text).toContain("Emal tamamlandı");
  });

  it.each([
    { state: { error: "JWT tapılmadı" } },
    {
      state: {
        summary: {
          outcome: "error",
          taskErrors: 1,
          fileErrors: 0,
          haltedOnTask: { status: "TASK_ERROR" },
        },
      },
    },
    { state: { summary: { outcome: "error", fileErrors: 1 } } },
  ])("shows fatal and task failures as errors: %j", async (fixture) => {
    const result = await runPopup(fixture);
    expect(result.initial.status.className).toBe("status error");
  });

  it("shows a stop outcome without a success indication", async () => {
    const result = await runPopup({
      state: { summary: { outcome: "stopped" } },
    });
    expect(result.initial.status.className).toBe("status stopped");
  });

  it("reports launch failure and restores start", async () => {
    const result = await runPopup({ startError: "Webpack runtime tapılmadı" }, [
      { type: "click", id: "start" },
    ]);
    expect(result.final.status).toEqual({
      text: "Webpack runtime tapılmadı",
      className: "status error",
    });
    expect(result.final.buttons).toContainEqual({
      id: "start",
      disabled: false,
    });
  });

  it.each(
    (
      [
        [{ type: "tasks", selected: [] }],
        [{ type: "input", id: "interval", value: "0.09" }],
        [{ type: "input", id: "interval", value: "60.1" }],
        [
          { type: "toggle", checked: false },
          { type: "input", id: "maxTasks", value: "0" },
        ],
        [
          { type: "toggle", checked: false },
          { type: "input", id: "maxTasks", value: "1.5" },
        ],
        [
          { type: "toggle", checked: false },
          { type: "input", id: "maxTasks", value: "100001" },
        ],
      ] satisfies PopupAction[][]
    ).map((actions) => ({ actions })),
  )("validates settings before launch: %j", async ({ actions }) => {
    const result = await runPopup({}, [
      ...actions,
      { type: "click", id: "start" },
    ]);
    expect(result.final.status.className).toBe("status error");
    expect(
      result.final.calls.some((call) => call.type === "portal/start"),
    ).toBe(false);
  });

  it("uses the same canonical settings for an empty disabled maxTasks field", async () => {
    const result = await runPopup({}, [
      { type: "tasks", selected: ["ExamineDoc"] },
      { type: "toggle", checked: false },
      { type: "input", id: "maxTasks", value: "" },
      { type: "input", id: "interval", value: "3" },
      { type: "toggle", checked: true },
      { type: "click", id: "start" },
    ]);
    const stored = ProcessingSettingsSchema.parse(
      result.final.storage.avisSettings,
    );
    expect(stored).toMatchObject({
      taskTypes: ["ExamineDoc"],
      maxTasks: 1,
      intervalSeconds: 3,
    });
  });

  it("opens the dashboard with the captured target tab", async () => {
    const result = await runPopup({}, [{ type: "click", id: "dashboard" }]);
    expect(result.final.calls).toContainEqual({
      type: "tabs/create",
      options: {
        url: "chrome-extension://fixture/dashboard.html?targetTabId=41",
      },
    });
  });
});
