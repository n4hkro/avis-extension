import { browser } from "wxt/browser";
import {
  DEFAULT_SETTINGS,
  normalizeSettings,
  type ProcessingSettings,
  ProcessingSettingsSchema,
} from "@/features/task-processing/settings";

const SETTINGS_KEY = "avisSettings";

export async function readSettings(): Promise<ProcessingSettings> {
  const stored = await browser.storage.local.get(SETTINGS_KEY);
  if (!(SETTINGS_KEY in stored)) return DEFAULT_SETTINGS;
  return normalizeSettings(stored[SETTINGS_KEY]);
}

export async function writeSettings(
  value: unknown,
): Promise<ProcessingSettings> {
  const settings = ProcessingSettingsSchema.parse(value);
  await browser.storage.local.set({ [SETTINGS_KEY]: settings });
  return settings;
}
