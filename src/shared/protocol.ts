import { z } from "zod";
import {
  type ProcessingSettings,
  ProcessingSettingsSchema,
} from "@/features/task-processing/settings";

const TabIdSchema = z.number().int().positive();
const IdentityKeySchema = z.string().uuid();
const DownloadNameSchema = z
  .string()
  .min(1)
  .max(250)
  .refine(
    (name) => !/[\\/]/.test(name) && name !== "." && name !== "..",
    "Endirmə adı qovluq yolu ola bilməz.",
  );

export const DownloadRequestSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("download/start"),
      url: z.string().max(2048),
      fileName: DownloadNameSchema,
      expectedSize: z
        .number()
        .int()
        .positive()
        .max(250 * 1024 * 1024)
        .optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("download/prepare"),
      url: z.string().max(2048),
      fileName: DownloadNameSchema,
    })
    .strict(),
  z
    .object({ type: z.literal("download/wait"), ticket: z.string().uuid() })
    .strict(),
  z
    .object({ type: z.literal("download/cancel"), ticket: z.string().uuid() })
    .strict(),
  z
    .object({
      type: z.literal("download/cancel-url"),
      url: z.string().max(2048),
    })
    .strict(),
]);

export type DownloadRequest = z.infer<typeof DownloadRequestSchema>;

export const ExtensionRequestSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("settings/get") }).strict(),
  z
    .object({
      type: z.literal("settings/save"),
      settings: ProcessingSettingsSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("portal/status"),
      targetTabId: TabIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("portal/start"),
      targetTabId: TabIdSchema,
      settings: ProcessingSettingsSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal("portal/stop"),
      targetTabId: TabIdSchema,
      documentKey: IdentityKeySchema,
      runKey: IdentityKeySchema,
    })
    .strict(),
]);

export type ExtensionRequest = z.infer<typeof ExtensionRequestSchema>;

export interface PortalStatus {
  documentKey?: string;
  documentId?: string;
  runKey?: string;
  targetTabId: number;
  pageUrl: string | null;
  isAvisPage: boolean;
  isTasksPage: boolean;
  hasSession: boolean;
  running: boolean;
  summary: Record<string, unknown> | null;
  error: string | null;
  runError: string | null;
  stopRequested: boolean;
}

export interface RequestResponseMap {
  "settings/get": ProcessingSettings;
  "settings/save": ProcessingSettings;
  "portal/status": PortalStatus;
  "portal/start": { started: true };
  "portal/stop": { requested: true };
}

export type ExtensionReply<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export const ExtensionReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), data: z.unknown() }).strict(),
  z.object({ ok: z.literal(false), error: z.string() }).strict(),
]);

export const DownloadReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), data: z.unknown() }).strict(),
  z.object({ ok: z.literal(false), error: z.string() }).strict(),
]);
