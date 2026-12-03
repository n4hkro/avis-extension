import { browser } from "wxt/browser";
import {
  type ProcessingSettings,
  toEngineConfig,
} from "@/features/task-processing/settings";
import type { PortalStatus } from "@/shared/protocol";

const AVIS_ORIGIN = "https://avis2.taxes.gov.az";
const TASKS_PATH_PREFIX = "/member/tasks";

interface PageProbe {
  hasSession: boolean;
  running: boolean;
  summary: Record<string, unknown> | null;
  hasTaskBadges: boolean;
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

  if (!url.pathname.startsWith(TASKS_PATH_PREFIX)) {
    return emptyStatus(targetTabId, pageUrl, {
      isAvisPage: true,
      error: "AVIS portalında /member/tasks səhifəsini açın.",
    });
  }

  try {
    const results = await browser.scripting.executeScript({
      target: { tabId: targetTabId },
      world: "MAIN",
      func: (): PageProbe => ({
        hasSession: Boolean(localStorage.getItem("aztax-jwt")),
        running: window.__AVIS_EXTENSION_RUNNING__ === true,
        summary: window.__AVIS_EXTENSION_STATE__?.summary ?? null,
        hasTaskBadges: Boolean(window.__AVIS_TASKTYPE_BADGES_V1__),
      }),
    });
    const probe = results[0]?.result;

    if (!probe) {
      return emptyStatus(targetTabId, pageUrl, {
        isAvisPage: true,
        isTasksPage: true,
        error: "Portalın vəziyyətini oxumaq mümkün olmadı.",
      });
    }

    if (!probe.hasTaskBadges) {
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

    return emptyStatus(targetTabId, pageUrl, {
      isAvisPage: true,
      isTasksPage: true,
      hasSession: probe.hasSession,
      running: probe.running,
      summary: probe.summary,
    });
  } catch {
    return emptyStatus(targetTabId, pageUrl, {
      isAvisPage: true,
      isTasksPage: true,
      error:
        "Bu tab üçün müvəqqəti icazə yoxdur. İkonu AVIS tabında basaraq paneli yenidən açın.",
    });
  }
}

export async function startProcessing(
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

  await browser.scripting.executeScript({
    target: { tabId: targetTabId },
    world: "MAIN",
    files: ["/tasktype-badges.js"],
  });

  const engineConfig = toEngineConfig(settings);

  await browser.scripting.executeScript({
    target: { tabId: targetTabId },
    world: "MAIN",
    func: (config: typeof engineConfig) => {
      window.__AVIS_EXTENSION_CONFIG__ = config;
      window.__AVIS_EXTENSION_STOP__ = false;
    },
    args: [engineConfig],
  });

  await browser.scripting.executeScript({
    target: { tabId: targetTabId },
    world: "MAIN",
    files: ["/console.js"],
  });
}

export async function requestSafeStop(targetTabId: number): Promise<void> {
  await browser.scripting.executeScript({
    target: { tabId: targetTabId },
    world: "MAIN",
    func: () => {
      window.__AVIS_EXTENSION_STOP__ = true;
    },
  });
}

export { AVIS_ORIGIN };
