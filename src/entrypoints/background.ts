import { browser } from "wxt/browser";
import { DownloadTracker } from "@/background/download-tracker";
import {
  getPortalStatus,
  requestSafeStop,
  startProcessing,
} from "@/background/portal-controller";
import { readSettings, writeSettings } from "@/background/settings-repository";
import { isAvisUrl } from "@/shared/portal";
import {
  DownloadRequestSchema,
  ExtensionRequestSchema,
} from "@/shared/protocol";

function isControlSender(sender: chrome.runtime.MessageSender): boolean {
  return (
    sender.id === browser.runtime.id &&
    (["/dashboard.html", "/popup.html"] as const).some((path) => {
      const expected = browser.runtime.getURL(path);
      return sender.url?.split(/[?#]/, 1)[0] === expected;
    })
  );
}

async function handleMessage(
  rawMessage: unknown,
  sender: chrome.runtime.MessageSender,
  downloads: DownloadTracker,
): Promise<unknown> {
  const downloadRequest = DownloadRequestSchema.safeParse(rawMessage);
  if (
    downloadRequest.success &&
    sender.id === browser.runtime.id &&
    sender.tab?.id !== undefined &&
    sender.frameId === 0 &&
    sender.url &&
    isAvisUrl(sender.url)
  ) {
    try {
      const request = downloadRequest.data;
      if (request.type === "download/cancel-url") {
        downloads.cancelUrl(sender.tab.id, request.url, sender.documentId);
        return { ok: true, data: null };
      }
      if (request.type === "download/start")
        return {
          ok: true,
          data: {
            ticket: await downloads.start(
              sender.tab.id,
              request.url,
              request.fileName,
              sender.documentId,
              request.expectedSize,
            ),
          },
        };
      if (request.type === "download/prepare")
        return {
          ok: true,
          data: {
            ticket: downloads.prepare(
              sender.tab.id,
              request.url,
              sender.documentId,
            ),
          },
        };
      if (request.type === "download/wait")
        return {
          ok: true,
          data: await downloads.wait(
            sender.tab.id,
            request.ticket,
            sender.documentId,
          ),
        };
      downloads.cancel(sender.tab.id, request.ticket, sender.documentId);
      return { ok: true, data: null };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
  if (!isControlSender(sender)) {
    return {
      ok: false,
      error: "Bu əməliyyat yalnız extension panelindən qəbul edilir.",
    };
  }

  const parsed = ExtensionRequestSchema.safeParse(rawMessage);
  if (!parsed.success) {
    return { ok: false, error: "Extension sorğusunun formatı düzgün deyil." };
  }

  try {
    const request = parsed.data;
    switch (request.type) {
      case "settings/get":
        return { ok: true, data: await readSettings() };
      case "settings/save":
        return { ok: true, data: await writeSettings(request.settings) };
      case "portal/status":
        return { ok: true, data: await getPortalStatus(request.targetTabId) };
      case "portal/start":
        await startProcessing(request.targetTabId, request.settings);
        return { ok: true, data: { started: true } };
      case "portal/stop":
        await requestSafeStop(
          request.targetTabId,
          request.documentKey,
          request.runKey,
        );
        downloads.cancelTab(request.targetTabId);
        return { ok: true, data: { requested: true } };
    }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export default defineBackground(() => {
  const downloads = new DownloadTracker(browser.downloads);
  browser.tabs.onRemoved.addListener((tabId) => downloads.cancelTab(tabId));
  const action = browser.action ?? browser.browserAction;
  action?.onClicked.addListener((tab) => {
    if (tab.id === undefined) return;

    const dashboardUrl = new URL(browser.runtime.getURL("/dashboard.html"));
    dashboardUrl.searchParams.set("targetTabId", String(tab.id));
    void browser.tabs.create({ url: dashboardUrl.toString() });
  });

  browser.runtime.onMessage.addListener((rawMessage, sender, sendResponse) => {
    void handleMessage(rawMessage, sender, downloads).then(
      sendResponse,
      (error) =>
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : String(error),
        }),
    );
    return true;
  });
});
