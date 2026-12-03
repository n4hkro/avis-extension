import { browser } from "wxt/browser";
import {
  ExtensionReplySchema,
  type ExtensionRequest,
  type RequestResponseMap,
} from "@/shared/protocol";

export async function sendRequest<K extends ExtensionRequest["type"]>(
  request: Extract<ExtensionRequest, { type: K }>,
): Promise<RequestResponseMap[K]> {
  const rawReply: unknown = await browser.runtime.sendMessage(request);
  const parsed = ExtensionReplySchema.safeParse(rawReply);

  if (!parsed.success) {
    throw new Error("Extension service worker-dən gözlənilməyən cavab alındı.");
  }
  if (!parsed.data.ok) throw new Error(parsed.data.error);

  return parsed.data.data as RequestResponseMap[K];
}
