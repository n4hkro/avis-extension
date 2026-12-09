// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/entrypoints/dashboard/App";
import { DEFAULT_SETTINGS } from "../src/features/task-processing/settings";
import type { PortalStatus } from "../src/shared/protocol";

const backend = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("../src/shared/messaging", () => ({ sendRequest: backend.send }));
let root: Root | undefined;
function status(overrides: Partial<PortalStatus> = {}): PortalStatus {
  return {
    targetTabId: 41,
    pageUrl: "https://avis2.taxes.gov.az/member/tasks",
    isAvisPage: true,
    isTasksPage: true,
    hasSession: true,
    running: false,
    summary: null,
    error: null,
    runError: null,
    stopRequested: false,
    documentKey: "00000000-0000-4000-8000-000000000041",
    runKey: "00000000-0000-4000-8000-000000000042",
    ...overrides,
  };
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  window.history.replaceState({}, "", "/dashboard.html?targetTabId=41");
  backend.send.mockImplementation(
    async (request: { type: string; settings?: unknown }) =>
      request.type === "settings/get"
        ? { ...DEFAULT_SETTINGS, allTasks: false, maxTasks: 3 }
        : request.type === "settings/save"
          ? request.settings
          : status(),
  );
});
afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});
async function mount(strict = true, errors: string[] = []) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host, {
    onUncaughtError: (error) => errors.push(String(error)),
  });
  await act(async () =>
    root?.render(
      strict ? (
        <React.StrictMode>
          <App />
        </React.StrictMode>
      ) : (
        <App />
      ),
    ),
  );
  return host;
}

describe("current audit: dashboard event and settings lifecycle (1, 6)", () => {
  it("shows completion with errors when later notifications succeeded", async () => {
    backend.send.mockImplementation(async (request: { type: string }) =>
      request.type === "settings/get"
        ? DEFAULT_SETTINGS
        : status({
            summary: {
              outcome: "error",
              completedWithErrors: true,
              processedTasks: 2,
              taskErrors: 1,
              readMarkedTotal: 1,
              haltedOnTask: null,
            },
            runError: "1 bildiriş oxundu; digər bildirişin faylı tapılmadı.",
          }),
    );
    const host = await mount();
    expect(host.querySelector(".status-card strong")?.textContent).toBe(
      "Emal xətalarla tamamlandı",
    );
    expect(host.querySelector(".status-card p")?.textContent).toContain(
      "1 bildiriş oxundu",
    );
  });

  it.each(["allTasks", "maxTasks", "interval"])(
    "preserves the dashboard while changing %s in StrictMode",
    async (control) => {
      const errors: string[] = [];
      const host = await mount(true, errors);
      for (let index = 0; index < 3; index++) {
        await act(async () => {
          if (control === "allTasks")
            (
              host.querySelector(".all-option input") as HTMLInputElement
            ).click();
          else {
            const input = host.querySelector(
              control === "maxTasks" ? "#max-tasks" : "#interval",
            ) as HTMLInputElement;
            Object.getOwnPropertyDescriptor(
              window.HTMLInputElement.prototype,
              "value",
            )!.set!.call(input, String(index + 4));
            input.dispatchEvent(new Event("input", { bubbles: true }));
          }
        });
      }
      expect(errors).toEqual([]);
      expect(host.querySelectorAll("input")).toHaveLength(7);
      if (control === "allTasks")
        expect(
          (host.querySelector(".all-option input") as HTMLInputElement).checked,
        ).toBe(true);
      else
        expect(
          (
            host.querySelector(
              control === "maxTasks" ? "#max-tasks" : "#interval",
            ) as HTMLInputElement
          ).value,
        ).toBe("6");
      await act(async () => {
        (host.querySelector(".button-quiet") as HTMLButtonElement).click();
      });
      const saved = backend.send.mock.calls.find(
        ([request]) => request.type === "settings/save",
      )?.[0]?.settings;
      expect(saved).toBeDefined();
      expect(saved[control === "interval" ? "intervalSeconds" : control]).toBe(
        control === "allTasks" ? true : 6,
      );
    },
  );
  it("keeps start disabled after settings failed even while status polling succeeds", async () => {
    vi.useFakeTimers();
    backend.send.mockImplementation(async (request: { type: string }) => {
      if (request.type === "settings/get")
        throw new Error("Settings unavailable");
      return status();
    });
    const host = await mount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2400);
    });
    const start = host.querySelector(".button-primary") as HTMLButtonElement;
    expect(start.disabled).toBe(true);
    await act(async () => start.click());
    expect(
      backend.send.mock.calls.some(
        ([request]) => request.type === "portal/start",
      ),
    ).toBe(false);
    expect(host.textContent).toContain("Settings unavailable");
  });
  it("keeps stop available for an existing run when preferences cannot load", async () => {
    backend.send.mockImplementation(async (request: { type: string }) => {
      if (request.type === "settings/get")
        throw new Error("Settings unavailable");
      return status({ running: true });
    });
    const host = await mount();
    expect(
      (host.querySelector(".button-primary") as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (host.querySelector(".button-stop") as HTMLButtonElement).disabled,
    ).toBe(false);
  });
  it("sends the current document and run identity when stopping", async () => {
    backend.send.mockImplementation(async (request: { type: string }) =>
      request.type === "settings/get"
        ? DEFAULT_SETTINGS
        : request.type === "portal/status"
          ? status({ running: true })
          : { requested: true },
    );
    const host = await mount();
    await act(async () =>
      (host.querySelector(".button-stop") as HTMLButtonElement).click(),
    );
    expect(backend.send.mock.calls).toContainEqual([
      {
        type: "portal/stop",
        targetTabId: 41,
        documentKey: "00000000-0000-4000-8000-000000000041",
        runKey: "00000000-0000-4000-8000-000000000042",
      },
    ]);
  });
  it("does not expose editable defaults while settings are still pending", async () => {
    vi.useFakeTimers();
    let resolveSettings!: (settings: typeof DEFAULT_SETTINGS) => void;
    backend.send.mockImplementation(async (request: { type: string }) =>
      request.type === "settings/get"
        ? new Promise((resolve) => {
            resolveSettings = resolve;
          })
        : status(),
    );
    const host = await mount(false);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1200);
    });
    expect(
      (host.querySelector(".button-primary") as HTMLButtonElement).disabled,
    ).toBe(true);
    expect((host.querySelector("#interval") as HTMLInputElement).disabled).toBe(
      true,
    );
    await act(async () => resolveSettings(DEFAULT_SETTINGS));
    expect(
      (host.querySelector(".button-primary") as HTMLButtonElement).disabled,
    ).toBe(false);
  });
});

describe("current audit: dashboard status ordering (13)", () => {
  it("keeps polling live when every status response takes longer than the polling interval", async () => {
    vi.useFakeTimers();
    let inFlight = 0;
    let peakInFlight = 0;
    backend.send.mockImplementation(async (request: { type: string }) => {
      if (request.type === "settings/get") return DEFAULT_SETTINGS;
      ++inFlight;
      peakInFlight = Math.max(peakInFlight, inFlight);
      await new Promise((resolve) => window.setTimeout(resolve, 1800));
      --inFlight;
      return status({ running: true });
    });
    const host = await mount(false);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(7200);
    });
    expect(
      (host.querySelector(".button-stop") as HTMLButtonElement).disabled,
    ).toBe(false);
    expect(host.querySelector(".status-running")).not.toBeNull();
    expect(peakInFlight).toBe(1);
  });

  it("ignores an old idle response after a new running response", async () => {
    vi.useFakeTimers();
    let running = false;
    let deferNext = false;
    let resolveOld!: (value: PortalStatus) => void;
    backend.send.mockImplementation(async (request: { type: string }) => {
      if (request.type === "settings/get") return DEFAULT_SETTINGS;
      if (request.type === "portal/start") {
        running = true;
        return { started: true };
      }
      if (deferNext) {
        deferNext = false;
        return new Promise((resolve) => {
          resolveOld = resolve;
        });
      }
      return status({ running });
    });
    const host = await mount(false);
    deferNext = true;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1200);
    });
    await act(async () => {
      (host.querySelector(".button-primary") as HTMLButtonElement).click();
    });
    await act(async () => resolveOld(status({ running: false })));
    expect(running).toBe(true);
    expect(
      (host.querySelector(".button-stop") as HTMLButtonElement).disabled,
    ).toBe(false);
    expect(
      (host.querySelector(".button-primary") as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(host.querySelector(".status-running")).not.toBeNull();
  });
  it("blocks new work if the latest status request fails", async () => {
    vi.useFakeTimers();
    const host = await mount(false);
    backend.send.mockRejectedValueOnce(new Error("Status unavailable"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1200);
    });
    expect(
      (host.querySelector(".button-primary") as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(host.textContent).toContain("Status unavailable");
  });
});

describe("full repository audit: pending settings and recovered status", () => {
  it.each([
    ["settings/save", ".button-quiet"],
    ["portal/start", ".button-primary"],
  ] as const)(
    "locks settings while %s uses a submitted snapshot",
    async (requestType, selector) => {
      let complete!: () => void;
      backend.send.mockImplementation(
        async (request: { type: string; settings?: unknown }) => {
          if (request.type === "settings/get")
            return { ...DEFAULT_SETTINGS, allTasks: false, maxTasks: 3 };
          if (request.type === requestType)
            return new Promise((resolve) => {
              complete = () =>
                resolve(
                  requestType === "settings/save"
                    ? request.settings
                    : { started: true },
                );
            });
          return status();
        },
      );
      const host = await mount(false);
      await act(async () => {
        (host.querySelector(selector) as HTMLButtonElement).click();
      });
      const controls = [...host.querySelectorAll("input")];
      expect(controls).toHaveLength(7);
      const disabledWhilePending = controls.every((input) =>
        input.matches(":disabled"),
      );
      await act(async () => complete());
      expect(disabledWhilePending).toBe(true);
      expect(controls.every((input) => !input.matches(":disabled"))).toBe(true);
      expect((host.querySelector("#max-tasks") as HTMLInputElement).value).toBe(
        "3",
      );
    },
  );

  it("clears a transient status error after a successful poll", async () => {
    vi.useFakeTimers();
    const host = await mount(false);
    backend.send.mockRejectedValueOnce(new Error("Temporary status failure"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1200);
    });
    expect(host.textContent).toContain("Temporary status failure");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1200);
    });
    expect(host.textContent).not.toContain("Temporary status failure");
    expect(
      (host.querySelector(".button-primary") as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it("retains an independent save error when status polling recovers", async () => {
    vi.useFakeTimers();
    const host = await mount(false);
    backend.send.mockRejectedValueOnce(new Error("Settings save failed"));
    await act(async () => {
      (host.querySelector(".button-quiet") as HTMLButtonElement).click();
    });
    backend.send.mockRejectedValueOnce(new Error("Temporary status failure"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2400);
    });
    expect(host.textContent).toContain("Settings save failed");
    expect(host.textContent).not.toContain("Temporary status failure");
  });
});
