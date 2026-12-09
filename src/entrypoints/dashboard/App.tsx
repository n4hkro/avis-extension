import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_SETTINGS,
  type ProcessingSettings,
  ProcessingSettingsSchema,
  TASK_TYPES,
  type TaskType,
} from "@/features/task-processing/settings";
import { sendRequest } from "@/shared/messaging";
import type { PortalStatus } from "@/shared/protocol";
import { runOutcome, summaryText } from "@/shared/run-presentation";

const TASK_LABELS: Record<TaskType, string> = {
  AdminDocReview: "AdminDocReview",
  ExamineDoc: "ExamineDoc",
  IntDocExamine: "IntDocExamine",
  OutDocExamine: "OutDocExamine",
};

function readTargetTabId(): number | null {
  const rawValue = new URLSearchParams(window.location.search).get(
    "targetTabId",
  );
  if (!rawValue || !/^\d+$/.test(rawValue)) return null;
  const value = Number(rawValue);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function getSummaryText(status: PortalStatus | null): string | null {
  const summary = status?.summary;
  if (!summary) return null;
  return summaryText(summary);
}

export function App() {
  const targetTabId = useMemo(readTargetTabId, []);
  const [settings, setSettings] =
    useState<ProcessingSettings>(DEFAULT_SETTINGS);
  const [status, setStatus] = useState<PortalStatus | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [statusKnown, setStatusKnown] = useState(false);
  const statusRequest = useRef(0);
  const activeStatusRequest = useRef<number | null>(null);
  const mounted = useRef(false);

  const refreshStatus = useCallback(
    async (force = false) => {
      if (
        targetTabId === null ||
        (!force && activeStatusRequest.current !== null)
      )
        return;
      const request = ++statusRequest.current;
      activeStatusRequest.current = request;
      try {
        const nextStatus = await sendRequest({
          type: "portal/status",
          targetTabId,
        });
        if (mounted.current && request === statusRequest.current) {
          setStatus(nextStatus);
          setStatusKnown(true);
          setStatusError(null);
        }
      } catch (error) {
        if (mounted.current && request === statusRequest.current) {
          setStatusKnown(false);
          setStatusError(
            error instanceof Error ? error.message : String(error),
          );
        }
      } finally {
        if (activeStatusRequest.current === request)
          activeStatusRequest.current = null;
      }
    },
    [targetTabId],
  );

  useEffect(() => {
    let cancelled = false;
    mounted.current = true;
    void (async () => {
      try {
        const stored = await sendRequest({ type: "settings/get" });
        if (!cancelled) {
          setSettings(stored);
          setSettingsLoaded(true);
        }
      } catch (error) {
        if (!cancelled)
          setNotice(error instanceof Error ? error.message : String(error));
      }
      if (!cancelled) await refreshStatus();
    })();

    const timer = window.setInterval(() => void refreshStatus(), 1200);
    return () => {
      cancelled = true;
      mounted.current = false;
      ++statusRequest.current;
      activeStatusRequest.current = null;
      window.clearInterval(timer);
    };
  }, [refreshStatus]);

  function toggleTaskType(taskType: TaskType) {
    setSettings((current) => {
      const selected = new Set(current.taskTypes);
      if (selected.has(taskType)) selected.delete(taskType);
      else selected.add(taskType);
      return {
        ...current,
        taskTypes: TASK_TYPES.filter((type) => selected.has(type)),
      };
    });
  }

  async function saveSettings() {
    if (!settingsLoaded || busy) return;
    setNotice(null);
    const parsed = ProcessingSettingsSchema.safeParse(settings);
    if (!parsed.success) {
      setNotice(parsed.error.issues[0]?.message ?? "Parametrləri yoxlayın.");
      return;
    }

    setBusy(true);
    try {
      const saved = await sendRequest({
        type: "settings/save",
        settings: parsed.data,
      });
      setSettings(saved);
      setNotice("Parametrlər yadda saxlandı.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  async function startProcessing() {
    if (targetTabId === null || !settingsLoaded || busy) return;
    setNotice(null);
    const parsed = ProcessingSettingsSchema.safeParse(settings);
    if (!parsed.success) {
      setNotice(parsed.error.issues[0]?.message ?? "Parametrləri yoxlayın.");
      return;
    }

    ++statusRequest.current;
    setBusy(true);
    try {
      await sendRequest({
        type: "portal/start",
        targetTabId,
        settings: parsed.data,
      });
      await refreshStatus(true);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  async function stopProcessing() {
    if (
      targetTabId === null ||
      !status?.running ||
      !status.documentKey ||
      !status.runKey
    ) {
      setNotice(
        "Cari emal üçün səhifə identikliyi təsdiqlənmədi; yeniləyib yenidən cəhd edin.",
      );
      return;
    }
    ++statusRequest.current;
    setStopping(true);
    setNotice(null);
    try {
      await sendRequest({
        type: "portal/stop",
        targetTabId,
        documentKey: status.documentKey,
        runKey: status.runKey,
      });
      setNotice(
        "Dayandırma istəyi göndərildi; cari sorğu bitəndən sonra yeni əməliyyat başlamayacaq.",
      );
      await refreshStatus(true);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : String(error));
    } finally {
      setStopping(false);
    }
  }

  const isReady = Boolean(
    statusKnown && status?.isTasksPage && status.hasSession && !status.error,
  );
  const controlsDisabled = !settingsLoaded || busy;
  const summaryText = getSummaryText(status);
  const hasRunError =
    Boolean(status?.runError) ||
    runOutcome(status?.summary ?? null) === "error";
  const wasStopped = runOutcome(status?.summary ?? null) === "stopped";

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand-mark" aria-hidden="true">
          A
        </div>
        <div>
          <p className="eyebrow">AVIS / KARG</p>
          <h1>İdarə paneli</h1>
        </div>
        <span
          className={`connection ${isReady && !hasRunError && !wasStopped ? "is-ready" : ""}`}
        >
          <span className="connection-dot" />
          {status?.running
            ? "Emal gedir"
            : hasRunError
              ? "Son emal xətalıdır"
              : wasStopped
                ? "Emal dayandırılıb"
                : isReady
                  ? "Portal hazırdır"
                  : "Portal yoxlanılır"}
        </span>
      </header>

      {targetTabId === null ? (
        <section className="notice notice-error" role="alert">
          Bu idarə paneli üçün hədəf tab tapılmadı. Extension ikonuna AVIS
          tabında basıb paneli oradan açın.
        </section>
      ) : null}

      <section className="target-card">
        <div className="target-icon" aria-hidden="true">
          ↗
        </div>
        <div className="target-copy">
          <strong>Əlaqələndirilmiş tab</strong>
          <span>{status?.pageUrl ?? "Hədəf tab tapılır…"}</span>
        </div>
        {status?.isTasksPage && status.hasSession ? (
          <span className="pill pill-success">Sessiya aktivdir</span>
        ) : null}
      </section>

      <div className="dashboard-grid">
        <section className="panel panel-settings">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">İŞ AXINI</p>
              <h2>Emal parametrləri</h2>
            </div>
            <span className="step-number">01</span>
          </div>

          <fieldset className="task-list" disabled={controlsDisabled}>
            <legend>Task type seçimi</legend>
            {TASK_TYPES.map((taskType) => (
              <label className="task-option" key={taskType}>
                <input
                  type="checkbox"
                  checked={settings.taskTypes.includes(taskType)}
                  onChange={() => toggleTaskType(taskType)}
                />
                <span>{TASK_LABELS[taskType]}</span>
              </label>
            ))}
          </fieldset>

          <div className="control-block">
            <label className="task-option all-option">
              <input
                type="checkbox"
                checked={settings.allTasks}
                disabled={controlsDisabled}
                onChange={(event) => {
                  const checked = event.currentTarget.checked;
                  setSettings((current) => ({
                    ...current,
                    allTasks: checked,
                  }));
                }}
              />
              <span>Bütün uyğun bildirişlər</span>
            </label>
            <label className="input-row" htmlFor="max-tasks">
              <span>Maksimum say</span>
              <input
                id="max-tasks"
                type="number"
                min="1"
                max="100000"
                step="1"
                value={settings.maxTasks}
                disabled={controlsDisabled || settings.allTasks}
                onChange={(event) => {
                  const value = Number(event.currentTarget.value);
                  setSettings((current) => ({
                    ...current,
                    maxTasks: value,
                  }));
                }}
              />
            </label>
            <p className="help-text">
              Limitsiz emal söndürüləndə göstərilən say qədər tapşırıq işlənir.
            </p>
          </div>

          <div className="control-block">
            <label className="input-row" htmlFor="interval">
              <span>Əməliyyatlar arası fasilə</span>
              <span className="input-with-suffix">
                <input
                  id="interval"
                  type="number"
                  min="0.1"
                  max="60"
                  step="0.1"
                  value={settings.intervalSeconds}
                  disabled={controlsDisabled}
                  onChange={(event) => {
                    const value = Number(event.currentTarget.value);
                    setSettings((current) => ({
                      ...current,
                      intervalSeconds: value,
                    }));
                  }}
                />
                <span>saniyə</span>
              </span>
            </label>
            <p className="help-text">
              Sabit intervaldır və hər fayldan, eləcə də hər tapşırıqdan sonra
              tətbiq olunur.
            </p>
          </div>

          <div className="button-row">
            <button
              className="button button-quiet"
              type="button"
              disabled={busy || !settingsLoaded}
              onClick={saveSettings}
            >
              Parametrləri yadda saxla
            </button>
            <button
              className="button button-primary"
              type="button"
              disabled={
                busy ||
                !settingsLoaded ||
                !isReady ||
                Boolean(status?.running) ||
                targetTabId === null
              }
              onClick={startProcessing}
            >
              Emalı başlat <span aria-hidden="true">→</span>
            </button>
          </div>
        </section>

        <aside className="side-column">
          <section className="panel panel-status">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">VƏZİYYƏT</p>
                <h2>Portal işi</h2>
              </div>
              <span className="step-number">02</span>
            </div>

            <div
              className={`status-card ${status?.running ? "status-running" : hasRunError ? "status-error" : wasStopped ? "status-stopped" : isReady ? "status-ready" : "status-waiting"}`}
            >
              <span className="status-symbol" aria-hidden="true">
                {status?.running
                  ? "Ⅱ"
                  : hasRunError
                    ? "×"
                    : wasStopped
                      ? "■"
                      : isReady
                        ? "✓"
                        : "…"}
              </span>
              <div>
                <strong>
                  {status?.running
                    ? "Emal davam edir"
                    : hasRunError
                      ? status?.summary?.completedWithErrors === true
                        ? "Emal xətalarla tamamlandı"
                        : "Emal xəta ilə dayandı"
                      : wasStopped
                        ? "Emal dayandırıldı"
                        : isReady
                          ? "İşə başlamağa hazırdır"
                          : "Hədəf tab gözlənilir"}
                </strong>
                <p>
                  {status?.error ??
                    status?.runError ??
                    (summaryText ||
                      "Panel yalnız açıldığı AVIS tabı ilə işləyir.")}
                </p>
              </div>
            </div>

            <button
              className="button button-stop"
              type="button"
              disabled={
                stopping ||
                status?.stopRequested ||
                !status?.running ||
                targetTabId === null
              }
              onClick={stopProcessing}
            >
              Təhlükəsiz dayandır
            </button>

            {statusError ? (
              <div className="inline-notice" role="alert">
                {statusError}
              </div>
            ) : null}
            {notice ? (
              <div className="inline-notice" role="status">
                {notice}
              </div>
            ) : null}
          </section>

          <section className="panel panel-safety">
            <p className="eyebrow">İCAZƏ VƏ TƏHLÜKƏSİZLİK</p>
            <h2>Əməliyyatlar hədəf tabda qalır</h2>
            <p>
              Dashboard ayrıca tabda açılır. Hər əməliyyat yalnız extension
              ikonuna basdığınız AVIS tabına yönləndirilir.
            </p>
            <ul>
              <li>Emal ardıcıl aparılır</li>
              <li>Naməlum task type-lar ötürülür</li>
              <li>İmzalama və təsdiqləmə işə salınmır</li>
            </ul>
          </section>
        </aside>
      </div>

      <footer className="footer">
        <span>AVIS Assistant · MV3</span>
        <span>İdarə paneli və portal tabı ayrılıqda işləyir</span>
      </footer>
    </main>
  );
}
