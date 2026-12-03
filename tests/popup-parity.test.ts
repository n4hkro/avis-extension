import { describe, expect, it } from "vitest";
import {
  type PopupAction,
  type PopupFixture,
  runPopup,
} from "./helpers/popup-harness";

async function parity(fixture: PopupFixture = {}, actions: PopupAction[] = []) {
  const original = await runPopup(fixture, actions, "upstream");
  const migrated = await runPopup(fixture, actions, "typescript");
  expect(migrated).toEqual(original);
  return migrated;
}

describe("original popup UI and browser orchestration", () => {
  it("loads defaults and adds task labels independently of processing", async () => {
    const result = await parity();
    expect(result.initial.status.text).toContain("Portal hazırdır");
    expect(
      result.initial.controls.filter((input) => input.checked),
    ).toHaveLength(5);
    expect(result.initial.buttons).toEqual([
      { id: "start", disabled: false },
      { id: "stop", disabled: true },
    ]);
    expect(result.initial.calls).toContainEqual({
      type: "scripting/execute",
      kind: "tasktype-badges.js",
      target: { tabId: 41 },
      world: "MAIN",
      files: ["tasktype-badges.js"],
      args: null,
    });
  });

  it("merges saved settings with defaults and preserves the avisSettings storage key", async () => {
    const result = await parity({
      storedSettings: {
        taskTypes: ["OutDocExamine"],
        allTasks: false,
        maxTasks: 17,
        intervalSeconds: 2.5,
      },
    });
    expect(
      result.initial.controls.find((input) => input.id === "maxTasks"),
    ).toMatchObject({ value: "17", disabled: false });
    expect(
      result.initial.controls.find((input) => input.id === "interval")?.value,
    ).toBe("2.5");
  });

  it.each([
    { storedSettings: { taskTypes: null } },
    { storageReadError: true },
  ])(
    "falls back to defaults when saved settings cannot be applied",
    async (fixture) => {
      const result = await parity(fixture);
      expect(
        result.initial.controls.filter((input) => input.checked),
      ).toHaveLength(5);
    },
  );

  it("toggles the maximum count field without changing its value", async () => {
    const result = await parity({}, [
      { type: "toggle", checked: false },
      { type: "input", id: "maxTasks", value: "13" },
    ]);
    expect(
      result.final.controls.find((input) => input.id === "maxTasks"),
    ).toMatchObject({ value: "13", disabled: false });
  });

  it("saves validated inputs, configures MAIN world and injects the full engine in order", async () => {
    const result = await parity({}, [
      { type: "tasks", selected: ["AdminDocReview", "IntDocExamine"] },
      { type: "toggle", checked: false },
      { type: "input", id: "maxTasks", value: "7" },
      { type: "input", id: "interval", value: "1.25" },
      { type: "click", id: "start" },
    ]);
    expect(result.final.storage.avisSettings).toEqual({
      taskTypes: ["AdminDocReview", "IntDocExamine"],
      allTasks: false,
      maxTasks: 7,
      intervalSeconds: 1.25,
    });
    expect(result.final.page.config).toEqual({
      taskTypes: ["AdminDocReview", "IntDocExamine"],
      maxTasks: 7,
      intervalMs: 1250,
    });
    expect(result.final.status.className).toBe("status success");
    const scriptKinds = result.final.calls
      .filter((call) => (call as { type: string }).type === "scripting/execute")
      .map((call) => (call as { kind: string }).kind);
    expect(scriptKinds).toEqual([
      "probe",
      "tasktype-badges.js",
      "probe",
      "tasktype-badges.js",
      "configure",
      "console.js",
    ]);
    expect(result.final.buttons).toEqual([
      { id: "start", disabled: true },
      { id: "stop", disabled: false },
    ]);
  });

  it("maps unlimited tasks to maxTasks=0 and rounds intervals to milliseconds", async () => {
    const result = await parity({}, [
      { type: "input", id: "interval", value: "0.1234" },
      { type: "click", id: "start" },
    ]);
    expect(result.final.page.config).toMatchObject({
      maxTasks: 0,
      intervalMs: 123,
    });
  });

  it.each([
    {
      actions: [{ type: "tasks", selected: [] }],
      error: "Ən azı bir taskType seçin",
    },
    {
      actions: [{ type: "input", id: "interval", value: "0.09" }],
      error: "0.1–60",
    },
    {
      actions: [{ type: "input", id: "interval", value: "60.1" }],
      error: "0.1–60",
    },
    {
      actions: [
        { type: "toggle", checked: false },
        { type: "input", id: "maxTasks", value: "0" },
      ],
      error: "1–100000",
    },
    {
      actions: [
        { type: "toggle", checked: false },
        { type: "input", id: "maxTasks", value: "1.5" },
      ],
      error: "1–100000",
    },
    {
      actions: [
        { type: "toggle", checked: false },
        { type: "input", id: "maxTasks", value: "100001" },
      ],
      error: "1–100000",
    },
  ] as { actions: PopupAction[]; error: string }[])(
    "keeps validation and error text: $error",
    async ({ actions, error }) => {
      const result = await parity({}, [
        ...actions,
        { type: "click", id: "start" },
      ]);
      expect(result.final.status.text).toContain(error);
      expect(result.final.status.className).toBe("status error");
      expect(result.final.page.config).toBeNull();
      expect(result.final.storage.avisSettings).toBeUndefined();
      expect(result.final.buttons[0]?.disabled).toBe(false);
    },
  );

  it.each([
    { token: null },
    { pageUrl: "https://avis2.taxes.gov.az/member/home" },
    {
      pageUrl: "http://avis2.taxes.gov.az/member/tasks",
      tabUrl: "https://avis2.taxes.gov.az/member/tasks",
    },
  ])(
    "does not inject the engine without a valid page/session",
    async (fixture) => {
      const result = await parity(fixture, [{ type: "click", id: "start" }]);
      expect(result.final.status.className).toBe("status error");
      expect(result.final.page.config).toBeNull();
    },
  );

  it.each([
    { noTab: true },
    { tabId: null },
    { tabUrl: null },
    { tabUrl: "http://avis2.taxes.gov.az/member/tasks" },
  ])("keeps the active-tab error handling", async (fixture) => {
    const result = await parity(fixture, [{ type: "click", id: "start" }]);
    expect(result.initial.status.text).toContain("Portal tabına keçin");
    expect(result.final.status.className).toBe("status error");
  });

  it("detects a processing race before configuring or injecting the engine", async () => {
    const result = await parity({}, [
      { type: "page", values: { __AVIS_EXTENSION_RUNNING__: true } },
      { type: "click", id: "start" },
    ]);
    expect(result.final.status.text).toContain("artıq davam edir");
    expect(result.final.page.config).toBeNull();
  });

  it("shows running state and sends the safe-stop flag to MAIN world", async () => {
    const result = await parity({ running: true }, [
      { type: "click", id: "stop" },
    ]);
    expect(result.initial.buttons[0]?.disabled).toBe(true);
    expect(result.final.page.stop).toBe(true);
    expect(result.final.status.text).toContain("Dayandırma istəyi göndərildi");
    expect(result.final.buttons[1]?.disabled).toBe(true);
  });

  it.each([
    {
      state: { error: "Fixture portal error" },
      text: "Son xəta: Fixture portal error",
      className: "status error",
    },
    {
      state: {
        summary: {
          processedTasks: 3,
          filesDownloadedTriggered: 5,
          fileErrors: 1,
        },
      },
      text: "Son emal: 3 bildiriş, 5 fayl, 1 fayl xətası.",
      className: "status success",
    },
  ])(
    "displays the previous run without changing report interpretation",
    async ({ text, className, ...fixture }) => {
      const result = await parity(fixture);
      expect(result.initial.status).toEqual({ text, className });
    },
  );

  it("continues the initial refresh if visual task labels fail", async () => {
    const result = await parity({
      scriptFailures: { "tasktype-badges.js": ["Fixture label failure"] },
    });
    expect(result.initial.status.text).toContain("Portal hazırdır");
    expect(result.initial.warnings).toHaveLength(1);
  });

  it.each([
    { storageWriteError: true },
    { scriptFailures: { "console.js": ["Fixture engine injection failure"] } },
    {
      scriptFailures: {
        "tasktype-badges.js": ["Initial label failure", "Start label failure"],
      },
    },
    { scriptFailures: { configure: ["Fixture config failure"] } },
  ])("restores the action buttons after a start failure", async (fixture) => {
    const result = await parity(fixture, [{ type: "click", id: "start" }]);
    expect(result.final.status.className).toBe("status error");
    expect(result.final.buttons).toEqual([
      { id: "start", disabled: false },
      { id: "stop", disabled: true },
    ]);
  });
});
