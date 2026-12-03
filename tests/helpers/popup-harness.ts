import { setImmediate } from "node:timers/promises";
import { Script } from "node:vm";
import { JSDOM, VirtualConsole } from "jsdom";
import { fakeToken, serializable } from "./engine-harness";
import { entrypointCode, readProject, upstreamCode } from "./source";

type ScriptKind =
  | "probe"
  | "configure"
  | "stop"
  | "tasktype-badges.js"
  | "console.js";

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
  scriptFailures?: Partial<Record<ScriptKind, string[]>>;
}

export type PopupAction =
  | { type: "tasks"; selected: string[] }
  | { type: "input"; id: string; value: string }
  | { type: "toggle"; checked: boolean }
  | { type: "click"; id: "start" | "stop" }
  | { type: "page"; values: Record<string, unknown> };

interface ScriptInvocation {
  target: { tabId: number };
  world: string;
  files?: string[];
  func?: (...args: unknown[]) => unknown;
  args?: unknown[];
}

let compiledPopup: string | undefined;

export async function runPopup(
  fixture: PopupFixture = {},
  actions: PopupAction[] = [],
  variant: "upstream" | "typescript" = "typescript",
) {
  const dom = new JSDOM(readProject("tests/fixtures/upstream/popup.html"), {
    url: "https://extension.invalid/popup.html",
    runScripts: "outside-only",
    virtualConsole: new VirtualConsole(),
  });
  const page = new JSDOM("<!doctype html><html><body></body></html>", {
    url: fixture.pageUrl ?? "https://avis2.taxes.gov.az/member/tasks",
    runScripts: "outside-only",
  });
  const globals = dom.window as unknown as Record<string, unknown>;
  const pageGlobals = page.window as unknown as Record<string, unknown>;
  pageGlobals.__AVIS_EXTENSION_RUNNING__ = fixture.running ?? false;
  pageGlobals.__AVIS_EXTENSION_STATE__ = fixture.state ?? null;
  const token = fixture.token === undefined ? fakeToken : fixture.token;
  if (token !== null) page.window.localStorage.setItem("aztax-jwt", token);
  const storage: Record<string, unknown> = {};
  if (fixture.storedSettings !== undefined)
    storage.avisSettings = fixture.storedSettings;
  const calls: unknown[] = [];
  const warnings: unknown[] = [];
  const failures = new Map(
    Object.entries(fixture.scriptFailures ?? {}).map(([kind, messages]) => [
      kind,
      [...messages],
    ]),
  );
  globals.chrome = {
    tabs: {
      async query(options: unknown) {
        calls.push({ type: "tabs/query", options });
        if (fixture.noTab) return [];
        return [
          {
            id: fixture.tabId === undefined ? 41 : fixture.tabId,
            url:
              fixture.tabUrl === null
                ? undefined
                : (fixture.tabUrl ?? page.window.location.href),
          },
        ];
      },
    },
    storage: {
      local: {
        async get(key: string) {
          calls.push({ type: "storage/get", key });
          if (fixture.storageReadError)
            throw new Error("Fixture storage read failed");
          return { ...storage };
        },
        async set(values: Record<string, unknown>) {
          calls.push({ type: "storage/set", values: serializable(values) });
          if (fixture.storageWriteError)
            throw new Error("Fixture storage write failed");
          Object.assign(storage, values);
        },
      },
    },
    scripting: {
      async executeScript(invocation: ScriptInvocation) {
        const functionCode = invocation.func?.toString() ?? "";
        const kind =
          invocation.files?.[0] ??
          (functionCode.includes("isHttps")
            ? "probe"
            : functionCode.includes("__AVIS_EXTENSION_CONFIG__")
              ? "configure"
              : "stop");
        calls.push(
          serializable({
            type: "scripting/execute",
            kind,
            target: invocation.target,
            world: invocation.world,
            files: invocation.files ?? null,
            args: invocation.args ?? null,
          }),
        );
        const failure = failures.get(kind)?.shift();
        if (failure) throw new Error(failure);
        if (invocation.files) {
          if (kind === "console.js")
            pageGlobals.__AVIS_EXTENSION_RUNNING__ = true;
          return [{ result: undefined }];
        }
        pageGlobals.__fixtureArgs = invocation.args ?? [];
        const result: unknown = new Script(
          "(" + functionCode + ")(...__fixtureArgs)",
        ).runInContext(page.getInternalVMContext(), { timeout: 1000 });
        return [{ result }];
      },
    },
  };
  dom.window.console.warn = (...args: unknown[]) => {
    warnings.push(serializable(args));
  };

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
        (button) => ({
          id: button.id,
          disabled: button.disabled,
        }),
      ),
      storage,
      calls,
      warnings,
      page: {
        running: pageGlobals.__AVIS_EXTENSION_RUNNING__,
        stop: pageGlobals.__AVIS_EXTENSION_STOP__ ?? null,
        config: pageGlobals.__AVIS_EXTENSION_CONFIG__ ?? null,
      },
    });

  try {
    compiledPopup ??= entrypointCode("popup");
    const result: unknown = new Script(
      variant === "upstream" ? upstreamCode("popup") : compiledPopup,
    ).runInContext(dom.getInternalVMContext(), { timeout: 1000 });
    await result;
    const initial = snapshot();
    for (const action of actions) {
      if (action.type === "tasks") {
        for (const input of dom.window.document.querySelectorAll<HTMLInputElement>(
          "#taskTypes input",
        )) {
          input.checked = action.selected.includes(input.value);
        }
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
        Object.assign(pageGlobals, action.values);
      } else {
        (
          dom.window.document.getElementById(action.id) as HTMLButtonElement
        ).click();
      }
      await setImmediate();
    }
    return { initial, final: snapshot() };
  } finally {
    dom.window.close();
    page.window.close();
  }
}
