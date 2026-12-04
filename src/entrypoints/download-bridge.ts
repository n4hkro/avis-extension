import { browser } from "wxt/browser";
import { isTasksUrl } from "@/shared/portal";
import { DownloadRequestSchema } from "@/shared/protocol";

export default defineUnlistedScript(() => {
  if (window.__AVIS_DOWNLOAD_BRIDGE_INSTALLED__ || !isTasksUrl(location.href))
    return;
  window.__AVIS_DOWNLOAD_BRIDGE_INSTALLED__ = true;
  window.addEventListener("message", (event: MessageEvent<unknown>) => {
    if (event.source !== window || event.origin !== location.origin) return;
    if (!event.data || typeof event.data !== "object") return;
    const envelope = event.data as Record<string, unknown>;
    if (
      envelope.channel !== "avis-download-request" ||
      typeof envelope.id !== "string" ||
      envelope.id.length > 100
    )
      return;
    const parsed = DownloadRequestSchema.safeParse(envelope.request);
    if (!parsed.success) return;
    const id = envelope.id;
    void browser.runtime.sendMessage(parsed.data).then(
      (reply: unknown) =>
        window.postMessage(
          { channel: "avis-download-reply", id, reply },
          location.origin,
        ),
      (error: unknown) =>
        window.postMessage(
          {
            channel: "avis-download-reply",
            id,
            reply: { ok: false, error: String(error) },
          },
          location.origin,
        ),
    );
  });
});
