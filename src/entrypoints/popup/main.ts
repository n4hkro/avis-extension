import type { EngineLaunchOptions } from "@/features/task-processing/engine-types";

interface PopupSettings {
  taskTypes: string[];
  allTasks: boolean;
  maxTasks: number;
  intervalSeconds: number;
}

("use strict");

const SUPPORTED_TASK_TYPES = [
  "AdminDocReview",
  "ExamineDoc",
  "IntDocExamine",
  "OutDocExamine",
];
const DEFAULT_SETTINGS = {
  taskTypes: [...SUPPORTED_TASK_TYPES],
  allTasks: true,
  maxTasks: 1,
  intervalSeconds: 1,
};

const $ = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const statusEl = $("#status");
const startButton = $<HTMLButtonElement>("#start");
const stopButton = $<HTMLButtonElement>("#stop");
const allTasksToggle = $<HTMLInputElement>("#allTasks");
const maxTasksInput = $<HTMLInputElement>("#maxTasks");
const intervalInput = $<HTMLInputElement>("#interval");

function showStatus(message: string, type = "") {
  statusEl.textContent = message;
  statusEl.className = "status" + (type ? " " + type : "");
}

function selectedTaskTypes() {
  return [
    ...document.querySelectorAll<HTMLInputElement>(
      '#taskTypes input[type="checkbox"]:checked',
    ),
  ]
    .map((input) => input.value)
    .filter((value) => SUPPORTED_TASK_TYPES.includes(value));
}

function applySettings(settings: PopupSettings) {
  for (const input of document.querySelectorAll<HTMLInputElement>(
    '#taskTypes input[type="checkbox"]',
  )) {
    input.checked = settings.taskTypes.includes(input.value);
  }
  allTasksToggle.checked = Boolean(settings.allTasks);
  maxTasksInput.value = String(settings.maxTasks || 1);
  maxTasksInput.disabled = allTasksToggle.checked;
  intervalInput.value = String(settings.intervalSeconds);
}

function readSettings() {
  return {
    taskTypes: selectedTaskTypes(),
    allTasks: allTasksToggle.checked,
    maxTasks: Number(maxTasksInput.value),
    intervalSeconds: Number(intervalInput.value),
  };
}

function validateSettings(settings: PopupSettings) {
  if (!settings.taskTypes.length) throw new Error("Ən azı bir taskType seçin.");
  if (
    !settings.allTasks &&
    (!Number.isInteger(settings.maxTasks) ||
      settings.maxTasks < 1 ||
      settings.maxTasks > 100000)
  ) {
    throw new Error("Bildiriş sayı 1–100000 aralığında tam ədəd olmalıdır.");
  }
  if (
    !Number.isFinite(settings.intervalSeconds) ||
    settings.intervalSeconds < 0.1 ||
    settings.intervalSeconds > 60
  ) {
    throw new Error("Sabit fasilə 0.1–60 saniyə aralığında olmalıdır.");
  }
}

async function getActiveTab(): Promise<
  chrome.tabs.Tab & { id: number; url: string }
> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (
    !tab ||
    !Number.isInteger(tab.id) ||
    !tab.url ||
    !tab.url.startsWith("https://")
  ) {
    throw new Error("Əvvəlcə AVIS/KARG portalını HTTPS səhifəsində açın.");
  }
  return tab as chrome.tabs.Tab & { id: number; url: string };
}

async function getPageState(tabId: number) {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    world: "MAIN",
    func: () => ({
      isHttps: location.protocol === "https:",
      isTasksPage: location.pathname.includes("/member/tasks"),
      hasToken: Boolean(localStorage.getItem("aztax-jwt")),
      running: window.__AVIS_EXTENSION_RUNNING__ === true,
      state: window.__AVIS_EXTENSION_STATE__ || null,
    }),
  });
  return results?.[0]?.result || null;
}

async function refreshStatus() {
  try {
    const tab = await getActiveTab();
    const state = await getPageState(tab.id);
    if (!state) {
      showStatus("Səhifənin vəziyyəti oxunmadı.");
      return;
    }
    if (state.isTasksPage) {
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          world: "MAIN",
          files: ["tasktype-badges.js"],
        });
      } catch (badgeError) {
        console.warn("[AVIS] taskType etiketləri əlavə edilmədi:", badgeError);
      }
    }
    if (state.running) {
      showStatus(
        "Emal davam edir. Dayandır düyməsi cari təhlükəsiz nöqtədə növbəti əməliyyatı saxlayacaq.",
      );
      startButton.disabled = true;
      stopButton.disabled = false;
      return;
    }
    startButton.disabled = false;
    stopButton.disabled = true;
    if (state.state?.error) {
      showStatus("Son xəta: " + state.state.error, "error");
    } else if (state.state?.summary) {
      const s = state.state.summary;
      showStatus(
        "Son emal: " +
          s.processedTasks +
          " bildiriş, " +
          s.filesDownloadedTriggered +
          " fayl, " +
          s.fileErrors +
          " fayl xətası.",
        "success",
      );
    } else {
      showStatus(
        "Portal hazırdır. Parametrləri seçib emalı başlada bilərsiniz.",
      );
    }
  } catch {
    showStatus(
      "Portal tabına keçin və AVIS/KARG səhifəsində paneli yenidən açın.",
    );
  }
}

async function startProcessing() {
  startButton.disabled = true;
  stopButton.disabled = true;
  try {
    const settings = readSettings();
    validateSettings(settings);
    await chrome.storage.local.set({ avisSettings: settings });

    const tab = await getActiveTab();
    const pageState = await getPageState(tab.id);
    if (
      !pageState?.isHttps ||
      !pageState?.isTasksPage ||
      !pageState?.hasToken
    ) {
      throw new Error(
        "AVIS/KARG daxilində /member/tasks səhifəsini açın və sessiyanı aktiv saxlayın.",
      );
    }
    if (pageState.running) throw new Error("Bu tabda emal artıq davam edir.");

    // Install the read-only taskType labels independently of processing.
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: "MAIN",
      files: ["tasktype-badges.js"],
    });

    const config = {
      taskTypes: settings.taskTypes,
      maxTasks: settings.allTasks ? 0 : settings.maxTasks,
      intervalMs: Math.round(settings.intervalSeconds * 1000),
    };

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: "MAIN",
      func: (value: EngineLaunchOptions) => {
        window.__AVIS_EXTENSION_CONFIG__ = value;
        window.__AVIS_EXTENSION_STOP__ = false;
      },
      args: [config],
    });

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: "MAIN",
      files: ["console.js"],
    });

    showStatus(
      "Emal başladıldı. Nəticə portalın Console bölməsində də görünəcək.",
      "success",
    );
    stopButton.disabled = false;
  } catch (error) {
    showStatus((error as Error).message || String(error), "error");
    startButton.disabled = false;
    stopButton.disabled = true;
  }
}

async function stopProcessing() {
  stopButton.disabled = true;
  try {
    const tab = await getActiveTab();
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: "MAIN",
      func: () => {
        window.__AVIS_EXTENSION_STOP__ = true;
        return true;
      },
    });
    showStatus(
      "Dayandırma istəyi göndərildi. Başladılmış sorğu bitdikdən sonra yeni fayl/tapşırıq başlamayacaq.",
    );
  } catch (error) {
    showStatus((error as Error).message || String(error), "error");
  }
}

allTasksToggle.addEventListener("change", () => {
  maxTasksInput.disabled = allTasksToggle.checked;
});
startButton.addEventListener("click", startProcessing);
stopButton.addEventListener("click", stopProcessing);

(async function init() {
  try {
    const stored = await chrome.storage.local.get("avisSettings");
    applySettings({ ...DEFAULT_SETTINGS, ...(stored.avisSettings || {}) });
  } catch {
    applySettings(DEFAULT_SETTINGS);
  }
  await refreshStatus();
})();
