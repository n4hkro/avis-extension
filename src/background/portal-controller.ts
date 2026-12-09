import { browser } from "wxt/browser";
import {
  type ProcessingSettings,
  toEngineConfig,
} from "@/features/task-processing/settings";
import { AVIS_ORIGIN, isTasksUrl } from "@/shared/portal";
import type { PortalStatus } from "@/shared/protocol";
import { writeSettings } from "./settings-repository";

const startingTabs = new Set<number>();

interface PageProbe {
  documentKey: string;
  runKey?: string;
  pageUrl: string;
  hasSession: boolean;
  running: boolean;
  summary: Record<string, unknown> | null;
  hasTaskBadges: boolean;
  runError: string | null;
  stopRequested: boolean;
}

function emptyStatus(
  targetTabId: number,
  pageUrl: string | null,
  values: Partial<PortalStatus> = {},
): PortalStatus {
  return {
    targetTabId,
    pageUrl,
    isAvisPage: false,
    isTasksPage: false,
    hasSession: false,
    running: false,
    summary: null,
    error: null,
    runError: null,
    stopRequested: false,
    ...values,
  };
}

export async function getPortalStatus(
  targetTabId: number,
): Promise<PortalStatus> {
  let tab: chrome.tabs.Tab;
  try {
    tab = await browser.tabs.get(targetTabId);
  } catch {
    return emptyStatus(targetTabId, null, {
      error: "Hədəf tab artıq açıq deyil.",
    });
  }

  const pageUrl = tab.url ?? null;
  if (!pageUrl) {
    return emptyStatus(targetTabId, null, {
      error: "Hədəf tabın ünvanı oxunmadı.",
    });
  }

  let url: URL;
  try {
    url = new URL(pageUrl);
  } catch {
    return emptyStatus(targetTabId, pageUrl, {
      error: "Hədəf tabın ünvanı düzgün deyil.",
    });
  }

  if (url.origin !== AVIS_ORIGIN) {
    return emptyStatus(targetTabId, pageUrl, {
      error:
        "Extension ikonuna AVIS portalı açıq tabda basın. Bu idarə paneli seçilmiş tabı yadda saxlayır.",
    });
  }

  // A same-document SPA navigation must not hide an existing run or its stop.
  let isTasksPage = isTasksUrl(pageUrl);

  try {
    const results = await browser.scripting.executeScript({
      target: { tabId: targetTabId },
      world: "MAIN",
      func: (): PageProbe | null => {
        if (location.origin !== "https://avis2.taxes.gov.az") return null;
        window.__AVIS_EXTENSION_DOCUMENT__ ??= crypto.randomUUID();
        window.__AVIS_TASKTYPE_BADGES_V1__?.scan?.();
        return {
          documentKey: window.__AVIS_EXTENSION_DOCUMENT__,
          runKey: window.__AVIS_EXTENSION_RUN__,
          pageUrl: location.href,
          hasSession: /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(
            localStorage.getItem("aztax-jwt") ?? "",
          ),
          running: window.__AVIS_EXTENSION_RUNNING__ === true,
          summary: window.__AVIS_EXTENSION_STATE__?.summary ?? null,
          hasTaskBadges: Boolean(window.__AVIS_TASKTYPE_BADGES_V1__),
          runError: window.__AVIS_EXTENSION_STATE__?.error ?? null,
          stopRequested: window.__AVIS_EXTENSION_STOP__ === true,
        };
      },
    });
    const probe = results[0]?.result;

    if (!probe) {
      return emptyStatus(targetTabId, pageUrl, {
        isAvisPage: true,
        isTasksPage,
        error: "Portalın vəziyyətini oxumaq mümkün olmadı.",
      });
    }
    isTasksPage = isTasksUrl(probe.pageUrl);

    if (isTasksPage && !probe.hasTaskBadges) {
      try {
        await browser.scripting.executeScript({
          target: { tabId: targetTabId },
          world: "MAIN",
          files: ["/tasktype-badges.js"],
        });
      } catch {
        // Task labels are a convenience; failure does not block processing.
      }
    }

    return emptyStatus(targetTabId, probe.pageUrl, {
      documentKey: probe.documentKey,
      documentId: results[0]?.documentId,
      runKey: probe.runKey,
      isAvisPage: true,
      isTasksPage,
      hasSession: probe.hasSession,
      running: probe.running,
      summary: probe.summary,
      runError: probe.runError,
      stopRequested: probe.stopRequested,
      error: probe.running
        ? null
        : !isTasksPage
          ? "AVIS portalında /member/tasks səhifəsini açın."
          : probe.hasSession
            ? null
            : "AVIS/KARG sessiyasını aktiv edin.",
    });
  } catch {
    return emptyStatus(targetTabId, pageUrl, {
      isAvisPage: true,
      isTasksPage,
      error:
        "Bu tab üçün müvəqqəti icazə yoxdur. İkonu AVIS tabında basaraq paneli yenidən açın.",
    });
  }
}

export async function startProcessing(
  targetTabId: number,
  settings: ProcessingSettings,
): Promise<void> {
  if (startingTabs.has(targetTabId))
    throw new Error("Bu AVIS tabında emal artıq başladılır.");
  startingTabs.add(targetTabId);
  try {
    await launchProcessing(targetTabId, settings);
  } finally {
    startingTabs.delete(targetTabId);
  }
}

async function launchProcessing(
  targetTabId: number,
  settings: ProcessingSettings,
): Promise<void> {
  const status = await getPortalStatus(targetTabId);
  if (status.error) throw new Error(status.error);
  if (!status.isTasksPage || !status.hasSession) {
    throw new Error(
      "AVIS/KARG sessiyasını aktiv edib /member/tasks səhifəsini açın.",
    );
  }
  if (status.running) throw new Error("Bu AVIS tabında emal artıq davam edir.");
  if (!status.documentKey)
    throw new Error("Portal sənədinin kimliyi təsdiqlənmədi.");
  const target = status.documentId
    ? { tabId: targetTabId, documentIds: [status.documentId] }
    : { tabId: targetTabId };
  // Only an accepted start can persist or inject its settings.
  await writeSettings(settings);

  try {
    await browser.scripting.executeScript({
      target,
      world: "MAIN",
      files: ["/tasktype-badges.js"],
    });
  } catch {
    // Visual labels do not block processing.
  }

  await browser.scripting.executeScript({
    target,
    world: "ISOLATED",
    files: ["/download-bridge.js"],
  });

  const engineConfig = toEngineConfig(settings);

  await browser.scripting.executeScript({
    target,
    world: "MAIN",
    files: ["/console.js"],
  });

  const results = await browser.scripting.executeScript({
    target,
    world: "MAIN",
    func: (config: typeof engineConfig, documentKey: string) => {
      if (
        window.__AVIS_EXTENSION_DOCUMENT__ !== documentKey ||
        !window.__AVIS_EXTENSION_LAUNCH__
      )
        return {
          started: false,
          error: "Portal sənədi dəyişdi; emalı yenidən başladın.",
        };
      return window.__AVIS_EXTENSION_LAUNCH__(config);
    },
    args: [engineConfig, status.documentKey],
  });
  const launch = results[0]?.result as
    | { started?: boolean; error?: string }
    | undefined;
  if (!launch?.started)
    throw new Error(launch?.error ?? "Mühərrikin başladılması təsdiqlənmədi.");
}

export async function requestSafeStop(
  targetTabId: number,
  expectedDocumentKey: string,
  expectedRunKey: string,
): Promise<void> {
  const status = await getPortalStatus(targetTabId);
  if (
    !status.isAvisPage ||
    !status.running ||
    status.documentKey !== expectedDocumentKey ||
    status.runKey !== expectedRunKey
  )
    throw new Error(
      "AVIS tabı və emal kimliyi dəyişib; dayandırma göndərilmədi.",
    );
  const target = status.documentId
    ? { tabId: targetTabId, documentIds: [status.documentId] }
    : { tabId: targetTabId };
  await browser.scripting.executeScript({
    target,
    world: "MAIN",
    func: (documentKey: string, runKey: string) => {
      if (
        window.__AVIS_EXTENSION_DOCUMENT__ !== documentKey ||
        window.__AVIS_EXTENSION_RUN__ !== runKey ||
        window.__AVIS_EXTENSION_RUNNING__ !== true
      )
        return false;
      window.__AVIS_EXTENSION_STOP__ = true;
      return true;
    },
    args: [expectedDocumentKey, expectedRunKey],
  });
}

export { AVIS_ORIGIN };
