import { setImmediate } from "node:timers/promises";
import { Script } from "node:vm";
import { JSDOM } from "jsdom";
import { serializable } from "./engine-harness";
import { entrypointCode, upstreamCode } from "./source";

export interface BadgeFixture {
  html: string;
  reactKeys?: {
    selector: string;
    key: string;
    kind: "props" | "fiber";
    property?: string;
    depth?: number;
    pending?: boolean;
  }[];
}

export type BadgeAction =
  | { type: "append"; selector: string; html: string }
  | { type: "key"; selector: string; value: string }
  | { type: "inject" }
  | { type: "disconnect" }
  | { type: "react-key"; selector: string; value: string }
  | { type: "text"; selector: string; value: string }
  | { type: "tick" };

let compiledBadges: string | undefined;

export async function runBadges(
  fixture: BadgeFixture,
  actions: BadgeAction[] = [],
  variant: "upstream" | "typescript" = "typescript",
) {
  const dom = new JSDOM(
    "<!doctype html><html><head></head><body>" +
      fixture.html +
      "</body></html>",
    {
      url: "https://avis2.taxes.gov.az/member/tasks",
      runScripts: "outside-only",
    },
  );
  const window = dom.window;
  const globals = window as unknown as Record<string, unknown>;
  Object.defineProperty(window.HTMLElement.prototype, "innerText", {
    configurable: true,
    get(this: HTMLElement) {
      return this.textContent;
    },
  });
  let frames = 0;
  let periodicScan: (() => void) | undefined;
  window.setInterval = (handler) => {
    if (typeof handler !== "function")
      throw new Error("Expected an interval callback");
    periodicScan = () => handler();
    return 1;
  };
  window.clearInterval = () => {
    periodicScan = undefined;
  };
  window.requestAnimationFrame = (callback) => {
    queueMicrotask(() => callback(0));
    return ++frames;
  };
  let networkRequests = 0;
  globals.fetch = () => {
    networkRequests++;
    throw new Error("Badges must not use the network.");
  };
  const rowProps = new Map<Element, Record<string, string>>();
  for (const attached of fixture.reactKeys ?? []) {
    const element = window.document.querySelector(attached.selector)!;
    const props = {
      ...rowProps.get(element),
      [attached.property ?? "data-row-key"]: attached.key,
    };
    rowProps.set(element, props);
    if (attached.kind === "props") {
      Object.assign(element, { __reactProps$fixture: props });
    } else {
      let fiber: Record<string, unknown> = {
        [attached.pending ? "pendingProps" : "memoizedProps"]: props,
      };
      for (let depth = 0; depth < (attached.depth ?? 0); depth++)
        fiber = { return: fiber };
      Object.assign(element, { __reactFiber$fixture: fiber });
    }
  }

  compiledBadges ??= entrypointCode("badges");
  const code = variant === "upstream" ? upstreamCode("badges") : compiledBadges;
  const inject = () =>
    new Script(code).runInContext(dom.getInternalVMContext(), {
      timeout: 1000,
    });
  const settle = async () => {
    await setImmediate();
    await setImmediate();
  };
  const snapshot = () => {
    const descriptor = Object.getOwnPropertyDescriptor(
      window,
      "__AVIS_TASKTYPE_BADGES_V1__",
    );
    return serializable({
      html: window.document.body.innerHTML,
      style:
        window.document.getElementById("avis-tasktype-badge-style")
          ?.textContent ?? null,
      styles: window.document.querySelectorAll("#avis-tasktype-badge-style")
        .length,
      badges: [
        ...window.document.querySelectorAll<HTMLElement>(
          ".avis-tasktype-badge",
        ),
      ].map((badge) => ({
        text: badge.textContent,
        taskType: badge.dataset.tasktype,
        parent: badge.parentElement?.className,
        ariaHidden: badge.getAttribute("aria-hidden"),
      })),
      api: {
        configurable: descriptor?.configurable,
        writable: descriptor?.writable,
      },
      networkRequests,
    });
  };

  try {
    inject();
    window.document.dispatchEvent(new window.Event("DOMContentLoaded"));
    await settle();
    const initial = snapshot();
    for (const action of actions) {
      if (action.type === "append") {
        window.document
          .querySelector(action.selector)!
          .insertAdjacentHTML("beforeend", action.html);
      } else if (action.type === "key") {
        window.document
          .querySelector(action.selector)!
          .setAttribute("data-row-key", action.value);
      } else if (action.type === "react-key") {
        const element = window.document.querySelector(action.selector);
        const props = element ? rowProps.get(element) : undefined;
        const property = Object.keys(props ?? {})[0];
        if (!props || !property)
          throw new Error("No React props found for row");
        props[property] = action.value;
      } else if (action.type === "text") {
        const node = [
          ...(window.document.querySelector(action.selector)?.childNodes ?? []),
        ]
          .reverse()
          .find((child) => child.nodeType === 3);
        if (!node) throw new Error("No existing text node found");
        node.nodeValue = action.value;
      } else if (action.type === "tick") {
        periodicScan?.();
      } else if (action.type === "inject") {
        inject();
      } else {
        (
          globals.__AVIS_TASKTYPE_BADGES_V1__ as { disconnect(): void }
        ).disconnect();
      }
      await settle();
    }
    return { initial, final: snapshot() };
  } finally {
    window.close();
  }
}
