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
    taskTypes: z.array(TaskTypeSchema).min(1, "Ən azı bir taskType seçin."),
    allTasks: z.boolean(),
    maxTasks: z.number().int(),
    intervalSeconds: z
      .number()
      .min(0.1, "Sabit fasilə 0.1–60 saniyə aralığında olmalıdır.")
      .max(60, "Sabit fasilə 0.1–60 saniyə aralığında olmalıdır."),
  })
  .strict()
  .superRefine((value, context) => {
    if (!value.allTasks && (value.maxTasks < 1 || value.maxTasks > 100_000)) {
      context.addIssue({
        code: "custom",
        path: ["maxTasks"],
        message: "Bildiriş sayı 1–100000 aralığında tam ədəd olmalıdır.",
      });
    }
  })
  .transform((value) => ({
    ...value,
    maxTasks:
      value.allTasks && (value.maxTasks < 1 || value.maxTasks > 100_000)
        ? 1
        : value.maxTasks,
  }));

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
