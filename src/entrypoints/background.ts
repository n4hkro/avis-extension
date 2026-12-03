import { browser } from "wxt/browser";
import {
  getPortalStatus,
  requestSafeStop,
  startProcessing,
} from "@/background/portal-controller";
import { readSettings, writeSettings } from "@/background/settings-repository";
import { ExtensionRequestSchema } from "@/shared/protocol";

function isDashboardSender(sender: chrome.runtime.MessageSender): boolean {
  const dashboardUrl = chrome.runtime.getURL("/dashboard.html");
  return Boolean(sender.url?.startsWith(dashboardUrl));
}

async function handleMessage(
  rawMessage: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  if (!isDashboardSender(sender)) {
    return {
      ok: false,
      error: "Bu əməliyyat yalnız extension idarə panelindən qəbul edilir.",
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
        await writeSettings(request.settings);
        await startProcessing(request.targetTabId, request.settings);
        return { ok: true, data: { started: true } };
      case "portal/stop":
        await requestSafeStop(request.targetTabId);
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
  browser.action.onClicked.addListener((tab) => {
    if (tab.id === undefined) return;

    const dashboardUrl = new URL(chrome.runtime.getURL("/dashboard.html"));
    dashboardUrl.searchParams.set("targetTabId", String(tab.id));
    void browser.tabs.create({ url: dashboardUrl.toString() });
  });

  chrome.runtime.onMessage.addListener((rawMessage, sender, sendResponse) => {
    void handleMessage(rawMessage, sender).then(sendResponse, (error) =>
      sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return true;
  });
});
