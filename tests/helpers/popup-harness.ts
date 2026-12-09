import { setImmediate } from "node:timers/promises";
import { Script } from "node:vm";
import { JSDOM, VirtualConsole } from "jsdom";
import {
  DEFAULT_SETTINGS,
  normalizeSettings,
  ProcessingSettingsSchema,
  TASK_TYPES,
} from "../../src/features/task-processing/settings";
import { isAvisUrl, isTasksUrl } from "../../src/shared/portal";
import {
  type ExtensionRequest,
  ExtensionRequestSchema,
  type PortalStatus,
} from "../../src/shared/protocol";
import { runOutcome, summaryText } from "../../src/shared/run-presentation";
import { fakeToken, serializable } from "./engine-harness";
import { entrypointCode, readProject } from "./source";

export interface PopupFixture {
  pageUrl?: string;
  tabUrl?: string | null;
  tabId?: number | null;
  noTab?: boolean;
  token?: string | null;
  running?: boolean;
  state?: unknown;
  storedSettings?: unknown;
  storageReadError?: boolean;
  storageWriteError?: boolean;
  startError?: string;
  deferStart?: boolean;
  stopError?: string;
  callbackChrome?: boolean;
}

export type PopupAction =
  | { type: "tasks"; selected: string[] }
  | { type: "input"; id: string; value: string }
  | { type: "toggle"; checked: boolean }
  | { type: "click"; id: "start" | "stop" | "dashboard" }
  | { type: "page"; values: Record<string, unknown> }
  | { type: "release-start" }
  | { type: "tick" };

/** Unit-level control-panel backend; native integration is in browser-smoke.ts. */
export async function runPopup(
  fixture: PopupFixture = {},
  actions: PopupAction[] = [],
) {
  const dom = new JSDOM(readProject("src/entrypoints/popup/index.html"), {
    url: "https://extension.invalid/popup.html",
    runScripts: "outside-only",
    virtualConsole: new VirtualConsole(),
  });
  const globals = dom.window as unknown as Record<string, unknown>;
  const page: Record<string, unknown> = {
    __AVIS_EXTENSION_DOCUMENT__: "00000000-0000-4000-8000-000000000041",
    __AVIS_EXTENSION_RUN__: "00000000-0000-4000-8000-000000000042",
    __AVIS_EXTENSION_RUNNING__: fixture.running ?? false,
    __AVIS_EXTENSION_STATE__: fixture.state ?? null,
    __AVIS_EXTENSION_STOP__: false,
  };
  const storage: Record<string, unknown> = {
    avisSettings: fixture.storedSettings ?? DEFAULT_SETTINGS,
  };
  const calls: Record<string, unknown>[] = [];
  let releaseStart!: () => void;
  const startGate = new Promise<void>((resolve) => {
    releaseStart = resolve;
  });
  let refresh: (() => void) | undefined;
  dom.window.setInterval = (handler: TimerHandler) => {
    refresh = handler as () => void;
    return 1;
  };
  dom.window.clearInterval = () => {};
  const pageUrl = fixture.pageUrl ?? "https://avis2.taxes.gov.az/member/tasks";
  const token = fixture.token === undefined ? fakeToken : fixture.token;
  const portalStatus = (targetTabId: number): PortalStatus => {
    const state = page.__AVIS_EXTENSION_STATE__ as {
      summary?: Record<string, unknown>;
      error?: string;
    } | null;
    const hasSession = /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(
      token ?? "",
    );
    return {
      targetTabId,
      pageUrl,
      isAvisPage: pageUrl.startsWith("https://avis2.taxes.gov.az/"),
      isTasksPage: isTasksUrl(pageUrl),
      hasSession,
      running: page.__AVIS_EXTENSION_RUNNING__ === true,
      stopRequested: page.__AVIS_EXTENSION_STOP__ === true,
      documentKey: page.__AVIS_EXTENSION_DOCUMENT__ as string,
      runKey: page.__AVIS_EXTENSION_RUN__ as string,
      summary: state?.summary ?? null,
      runError: state?.error ?? null,
      error:
        isAvisUrl(pageUrl) && page.__AVIS_EXTENSION_RUNNING__ === true
          ? null
          : !isTasksUrl(pageUrl)
            ? "AVIS portalında /member/tasks səhifəsini açın."
            : !hasSession
              ? "AVIS/KARG sessiyasını aktiv edin."
              : null,
    };
  };
  const request = async (raw: ExtensionRequest) => {
    const value = ExtensionRequestSchema.parse(raw);
    calls.push(serializable(value) as Record<string, unknown>);
    switch (value.type) {
      case "settings/get":
        if (fixture.storageReadError)
          throw new Error("Fixture storage read failed");
        return normalizeSettings(storage.avisSettings);
      case "settings/save":
        if (fixture.storageWriteError)
          throw new Error("Fixture storage write failed");
        storage.avisSettings = value.settings;
        return value.settings;
      case "portal/status":
        return portalStatus(value.targetTabId);
      case "portal/start": {
        if (fixture.deferStart) await startGate;
        if (fixture.storageWriteError)
          throw new Error("Fixture storage write failed");
        storage.avisSettings = value.settings;
        const status = portalStatus(value.targetTabId);
        if (status.error) throw new Error(status.error);
        if (status.running) throw new Error("Bu tabda emal artıq davam edir.");
        if (fixture.startError) throw new Error(fixture.startError);
        page.__AVIS_EXTENSION_RUNNING__ = true;
        page.__AVIS_EXTENSION_STOP__ = false;
        page.__AVIS_EXTENSION_STATE__ = { running: true };
        return { started: true };
      }
      case "portal/stop":
        if (fixture.stopError) throw new Error(fixture.stopError);
        page.__AVIS_EXTENSION_STOP__ = true;
        return { requested: true };
    }
  };
  Object.assign(globals, {
    DEFAULT_SETTINGS,
    TASK_TYPES,
    ProcessingSettingsSchema,
    isAvisUrl,
    sendRequest: async (value: ExtensionRequest) => {
      try {
        return await request(value);
      } catch (error) {
        throw new dom.window.Error(
          error instanceof Error ? error.message : String(error),
        );
      }
    },
    runOutcome,
    summaryText,
    chrome: {
      tabs: {
        async query() {
          return fixture.noTab
            ? []
            : [
                {
                  id: fixture.tabId === undefined ? 41 : fixture.tabId,
                  url:
                    fixture.tabUrl === null
                      ? undefined
                      : (fixture.tabUrl ?? pageUrl),
                },
              ];
        },
        async create(options: unknown) {
          calls.push({ type: "tabs/create", options });
        },
      },
      runtime: {
        getURL: (path: string) => "chrome-extension://fixture" + path,
      },
    },
  });
  globals.browser = globals.chrome;
  if (fixture.callbackChrome) {
    const native = globals.browser as {
      tabs: {
        query(): Promise<unknown>;
        create(options: unknown): Promise<void>;
      };
      runtime: unknown;
    };
    globals.chrome = {
      ...native,
      tabs: {
        query: (_options: unknown, callback?: (tabs: unknown) => void) => {
          void native.tabs.query().then((tabs) => callback?.(tabs));
        },
        create: (options: unknown, callback?: () => void) => {
          void native.tabs.create(options).then(() => callback?.());
        },
      },
    };
  }
  const snapshot = () =>
    serializable({
      status: {
        text: dom.window.document.getElementById("status")?.textContent,
        className: dom.window.document.getElementById("status")?.className,
      },
      controls: [...dom.window.document.querySelectorAll("input")].map(
        (input) => ({
          id: input.id,
          value: input.value,
          checked: input.checked,
          disabled: input.disabled,
        }),
      ),
      buttons: [...dom.window.document.querySelectorAll("button")].map(
        (button) => ({ id: button.id, disabled: button.disabled }),
      ),
      storage,
      calls,
      page: {
        running: page.__AVIS_EXTENSION_RUNNING__,
        stop: page.__AVIS_EXTENSION_STOP__,
      },
    });
  const settle = async () => {
    await setImmediate();
    await setImmediate();
  };
  try {
    new Script(entrypointCode("popup")).runInContext(
      dom.getInternalVMContext(),
      { timeout: 1000 },
    );
    await settle();
    const initial = snapshot();
    const steps: ReturnType<typeof snapshot>[] = [];
    for (const action of actions) {
      if (action.type === "tasks") {
        for (const input of dom.window.document.querySelectorAll<HTMLInputElement>(
          "#taskTypes input",
        ))
          input.checked = action.selected.includes(input.value);
      } else if (action.type === "input") {
        const input = dom.window.document.getElementById(
          action.id,
        ) as HTMLInputElement;
        input.value = action.value;
        input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
      } else if (action.type === "toggle") {
        const input = dom.window.document.getElementById(
          "allTasks",
        ) as HTMLInputElement;
        input.checked = action.checked;
        input.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
      } else if (action.type === "page") {
        Object.assign(page, action.values);
        refresh?.();
      } else if (action.type === "tick") refresh?.();
      else if (action.type === "release-start") releaseStart();
      else
        (
          dom.window.document.getElementById(action.id) as HTMLButtonElement
        ).click();
      await settle();
      steps.push(snapshot());
    }
    return { initial, final: snapshot(), steps };
  } finally {
    releaseStart();
    await settle();
    dom.window.close();
  }
}
