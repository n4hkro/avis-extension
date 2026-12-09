import { browser } from "wxt/browser";
import { z } from "zod";
import { ProcessingSettingsSchema } from "@/features/task-processing/settings";
import {
  ExtensionReplySchema,
  type ExtensionRequest,
  type RequestResponseMap,
} from "@/shared/protocol";

const PortalStatusSchema = z
  .object({
    documentKey: z.string().uuid().optional(),
    documentId: z.string().optional(),
    runKey: z.string().uuid().optional(),
    targetTabId: z.number().int().positive(),
    pageUrl: z.string().url().nullable(),
    isAvisPage: z.boolean(),
    isTasksPage: z.boolean(),
    hasSession: z.boolean(),
    running: z.boolean(),
    summary: z.record(z.string(), z.unknown()).nullable(),
    error: z.string().nullable(),
    runError: z.string().nullable(),
    stopRequested: z.boolean(),
  })
  .strict();

const responseDataSchemas = {
  "settings/get": ProcessingSettingsSchema,
  "settings/save": ProcessingSettingsSchema,
  "portal/status": PortalStatusSchema,
  "portal/start": z.object({ started: z.literal(true) }).strict(),
  "portal/stop": z.object({ requested: z.literal(true) }).strict(),
} as const;

export async function sendRequest<K extends ExtensionRequest["type"]>(
  request: Extract<ExtensionRequest, { type: K }>,
): Promise<RequestResponseMap[K]> {
  const rawReply: unknown = await browser.runtime.sendMessage(request);
  const parsed = ExtensionReplySchema.safeParse(rawReply);

  if (!parsed.success) {
    throw new Error("Extension service worker-dən gözlənilməyən cavab alındı.");
  }
  if (!parsed.data.ok) throw new Error(parsed.data.error);

  const data = responseDataSchemas[request.type].safeParse(parsed.data.data);
  if (!data.success)
    throw new Error(
      "Extension service worker-dən gözlənilməyən məlumat alındı.",
    );
  return data.data as RequestResponseMap[K];
}
