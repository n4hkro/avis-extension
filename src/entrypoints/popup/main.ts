import { browser } from "wxt/browser";
import {
  DEFAULT_SETTINGS,
  type ProcessingSettings,
  ProcessingSettingsSchema,
  TASK_TYPES,
} from "@/features/task-processing/settings";
import { sendRequest } from "@/shared/messaging";
import { isAvisUrl } from "@/shared/portal";
import type { PortalStatus } from "@/shared/protocol";
import { runOutcome, summaryText } from "@/shared/run-presentation";

const $ = <T extends HTMLElement>(selector: string) => {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Panel elementi tapılmadı: ${selector}`);
  return element;
};
const statusEl = $("#status");
const startButton = $<HTMLButtonElement>("#start");
const stopButton = $<HTMLButtonElement>("#stop");
const dashboardButton = $<HTMLButtonElement>("#dashboard");
const allTasksToggle = $<HTMLInputElement>("#allTasks");
const maxTasksInput = $<HTMLInputElement>("#maxTasks");
const intervalInput = $<HTMLInputElement>("#interval");
let targetTabId: number | null = null;
let status: PortalStatus | null = null;
let busy = true;
let stopping = false;
let refreshing = false;
let settingsLoaded = false;
let statusKnown = false;
let statusRequest = 0;
let statusError: string | null = null;
let notice: { message: string; type: string } | null = null;

function showStatus(message: string, type = "") {
  statusEl.textContent = message;
  statusEl.className = `status${type ? ` ${type}` : ""}`;
}

function renderControls() {
  startButton.disabled =
    busy ||
    !settingsLoaded ||
    !statusKnown ||
    !status?.isTasksPage ||
    !status.hasSession ||
    Boolean(status.error) ||
    status.running;
  stopButton.disabled = stopping || !status?.running || status.stopRequested;
  dashboardButton.disabled = targetTabId === null;
  for (const input of document.querySelectorAll<HTMLInputElement>(
    ".section input",
  ))
    input.disabled = busy || !settingsLoaded;
  maxTasksInput.disabled = busy || !settingsLoaded || allTasksToggle.checked;
}

function applySettings(settings: ProcessingSettings) {
  for (const input of document.querySelectorAll<HTMLInputElement>(
    '#taskTypes input[type="checkbox"]',
  ))
    input.checked = settings.taskTypes.includes(
      input.value as ProcessingSettings["taskTypes"][number],
    );
  allTasksToggle.checked = settings.allTasks;
  maxTasksInput.value = String(settings.maxTasks);
  maxTasksInput.disabled = settings.allTasks;
  intervalInput.value = String(settings.intervalSeconds);
}

function readSettings(): ProcessingSettings {
  const result = ProcessingSettingsSchema.safeParse({
    taskTypes: [
      ...document.querySelectorAll<HTMLInputElement>(
        "#taskTypes input:checked",
      ),
    ]
      .map((input) => input.value)
      .filter((value) => (TASK_TYPES as readonly string[]).includes(value)),
    allTasks: allTasksToggle.checked,
    maxTasks: Number(maxTasksInput.value),
    intervalSeconds: Number(intervalInput.value),
  });
  if (!result.success)
    throw new Error(
      result.error.issues[0]?.message ?? "Parametrləri yoxlayın.",
    );
  return result.data;
}

function renderStatus() {
  if (notice) showStatus(notice.message, notice.type);
  else if (statusError) showStatus(statusError, "error");
  else if (!settingsLoaded) showStatus("Parametrlər yüklənir…");
  else if (status?.error) showStatus(status.error, "error");
  else if (status?.running)
    showStatus(
      status.stopRequested
        ? "Dayandırma istəyi göndərildi; cari əməliyyatın bitməsi gözlənilir."
        : "Emal davam edir. Təhlükəsiz dayandır düyməsi ilə saxlaya bilərsiniz.",
    );
  else if (status?.runError) showStatus(status.runError, "error");
  else if (status?.summary) {
    const outcome = runOutcome(status.summary);
    showStatus(summaryText(status.summary), outcome ?? "error");
  } else if (statusKnown)
    showStatus("Portal hazırdır. Parametrləri seçib emalı başlada bilərsiniz.");
}

async function refreshStatus(force = false) {
  if (targetTabId === null || (refreshing && !force)) return;
  const request = ++statusRequest;
  refreshing = true;
  try {
    const nextStatus = await sendRequest({
      type: "portal/status",
      targetTabId,
    });
    if (request !== statusRequest) return;
    status = nextStatus;
    statusKnown = true;
    statusError = null;
  } catch (error) {
    if (request !== statusRequest) return;
    statusKnown = false;
    statusError = error instanceof Error ? error.message : String(error);
  } finally {
    if (request === statusRequest) {
      refreshing = false;
      renderStatus();
      renderControls();
    }
  }
}

async function startProcessing() {
  if (targetTabId === null || !settingsLoaded || busy) return;
  ++statusRequest;
  refreshing = false;
  busy = true;
  notice = null;
  renderControls();
  try {
    const settings = readSettings();
    notice = { message: "Emal başladılır…", type: "" };
    renderStatus();
    await sendRequest({ type: "portal/start", targetTabId, settings });
    notice = null;
    await refreshStatus(true);
  } catch (error) {
    notice = {
      message: error instanceof Error ? error.message : String(error),
      type: "error",
    };
    renderStatus();
  } finally {
    busy = false;
    renderControls();
  }
}

async function stopProcessing() {
  if (
    targetTabId === null ||
    !status?.running ||
    !status.documentKey ||
    !status.runKey
  ) {
    notice = {
      message:
        "Cari emal üçün səhifə identikliyi təsdiqlənmədi; yeniləyib yenidən cəhd edin.",
      type: "error",
    };
    renderStatus();
    return;
  }
  ++statusRequest;
  refreshing = false;
  notice = null;
  stopping = true;
  renderControls();
  try {
    await sendRequest({
      type: "portal/stop",
      targetTabId,
      documentKey: status.documentKey,
      runKey: status.runKey,
    });
    await refreshStatus(true);
  } catch (error) {
    notice = {
      message: error instanceof Error ? error.message : String(error),
      type: "error",
    };
    renderStatus();
  } finally {
    stopping = false;
    renderControls();
  }
}

allTasksToggle.addEventListener("change", () => {
  renderControls();
});
for (const input of document.querySelectorAll<HTMLInputElement>(
  ".section input",
))
  for (const event of ["input", "change"])
    input.addEventListener(event, () => {
      notice = null;
      renderStatus();
    });
startButton.addEventListener("click", () => {
  void startProcessing();
});
stopButton.addEventListener("click", () => {
  void stopProcessing();
});
dashboardButton.addEventListener("click", () => {
  if (targetTabId !== null)
    void browser.tabs.create({
      url: `${browser.runtime.getURL("/dashboard.html")}?targetTabId=${targetTabId}`,
    });
});

renderControls();
void (async () => {
  applySettings(DEFAULT_SETTINGS);
  try {
    const [tab] = await browser.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (!tab?.id || !tab.url || !isAvisUrl(tab.url))
      throw new Error("AVIS portalında /member/tasks səhifəsini açın.");
    targetTabId = tab.id;
    applySettings(await sendRequest({ type: "settings/get" }));
    settingsLoaded = true;
    await refreshStatus(true);
  } catch (error) {
    notice = {
      message: error instanceof Error ? error.message : String(error),
      type: "error",
    };
    renderStatus();
  } finally {
    busy = false;
    renderControls();
  }
})();
const refreshTimer = window.setInterval(() => {
  void refreshStatus();
}, 1000);
window.addEventListener("pagehide", () => window.clearInterval(refreshTimer), {
  once: true,
});
