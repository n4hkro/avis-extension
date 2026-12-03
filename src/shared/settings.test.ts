import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  normalizeSettings,
  ProcessingSettingsSchema,
  toEngineConfig,
} from "@/features/task-processing/settings";
import { ExtensionRequestSchema } from "@/shared/protocol";

describe("processing settings", () => {
  it("accepts the shipped defaults", () => {
    expect(ProcessingSettingsSchema.parse(DEFAULT_SETTINGS)).toEqual(
      DEFAULT_SETTINGS,
    );
  });

  it("rejects empty task selections and out-of-range controls", () => {
    expect(
      ProcessingSettingsSchema.safeParse({
        ...DEFAULT_SETTINGS,
        taskTypes: [],
      }).success,
    ).toBe(false);
    expect(
      ProcessingSettingsSchema.safeParse({
        ...DEFAULT_SETTINGS,
        intervalSeconds: 60.1,
      }).success,
    ).toBe(false);
    expect(
      ProcessingSettingsSchema.safeParse({
        ...DEFAULT_SETTINGS,
        allTasks: false,
        maxTasks: 0,
      }).success,
    ).toBe(false);
  });

  it("falls back safely when stored settings are corrupt", () => {
    expect(normalizeSettings({ taskTypes: ["unknown"] })).toEqual(
      DEFAULT_SETTINGS,
    );
  });

  it("maps dashboard limits to the portal engine contract", () => {
    expect(
      toEngineConfig({
        ...DEFAULT_SETTINGS,
        allTasks: true,
        intervalSeconds: 1.5,
      }),
    ).toEqual({
      taskTypes: [...DEFAULT_SETTINGS.taskTypes],
      maxTasks: 0,
      intervalMs: 1500,
    });
  });
});

describe("extension message boundary", () => {
  it("rejects malformed target tab ids and settings", () => {
    expect(
      ExtensionRequestSchema.safeParse({
        type: "portal/start",
        targetTabId: -1,
        settings: DEFAULT_SETTINGS,
      }).success,
    ).toBe(false);
    expect(
      ExtensionRequestSchema.safeParse({
        type: "portal/start",
        targetTabId: 12,
        settings: { ...DEFAULT_SETTINGS, taskTypes: [] },
      }).success,
    ).toBe(false);
  });
});
