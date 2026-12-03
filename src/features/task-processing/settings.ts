import { z } from "zod";

export const TASK_TYPES = [
  "AdminDocReview",
  "ExamineDoc",
  "IntDocExamine",
  "OutDocExamine",
] as const;

export const TaskTypeSchema = z.enum(TASK_TYPES);
export type TaskType = z.infer<typeof TaskTypeSchema>;

export const ProcessingSettingsSchema = z
  .object({
    taskTypes: z.array(TaskTypeSchema).min(1),
    allTasks: z.boolean(),
    maxTasks: z.number().int().min(1).max(100_000),
    intervalSeconds: z.number().min(0.1).max(60),
  })
  .strict();

export type ProcessingSettings = z.infer<typeof ProcessingSettingsSchema>;

export const DEFAULT_SETTINGS: ProcessingSettings = {
  taskTypes: [...TASK_TYPES],
  allTasks: true,
  maxTasks: 1,
  intervalSeconds: 1,
};

export function normalizeSettings(value: unknown): ProcessingSettings {
  const parsed = ProcessingSettingsSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_SETTINGS;
}

export interface EngineConfig {
  taskTypes: TaskType[];
  maxTasks: number;
  intervalMs: number;
}

export function toEngineConfig(settings: ProcessingSettings): EngineConfig {
  return {
    taskTypes: [...settings.taskTypes],
    maxTasks: settings.allTasks ? 0 : settings.maxTasks,
    intervalMs: Math.round(settings.intervalSeconds * 1000),
  };
}
