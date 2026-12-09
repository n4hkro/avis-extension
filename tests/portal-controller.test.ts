import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getPortalStatus,
  requestSafeStop,
  startProcessing,
} from "../src/background/portal-controller";
import type { EngineLaunchOptions } from "../src/features/task-processing/engine-types";
import { DEFAULT_SETTINGS } from "../src/features/task-processing/settings";

const fixture = vi.hoisted(() => ({
  api: {
    tabs: { get: vi.fn() },
    scripting: { executeScript: vi.fn() },
    storage: { local: { set: vi.fn() } },
  },
}));
vi.mock("wxt/browser", () => ({ browser: fixture.api }));
interface Page {
  url: string;
  __AVIS_EXTENSION_RUNNING__: boolean;
  __AVIS_EXTENSION_STOP__: boolean;
  __AVIS_EXTENSION_CONFIG__?: EngineLaunchOptions;
  __AVIS_TASKTYPE_BADGES_V1__: { scan(): void };
  __AVIS_EXTENSION_DOCUMENT__?: string;
  __AVIS_EXTENSION_RUN__?: string;
  __AVIS_EXTENSION_LAUNCH__?: (
    config?: EngineLaunchOptions,
  ) => Promise<{ started: boolean; error?: string }>;
}
interface Injection {
  target: { tabId: number; documentIds?: string[] };
  files?: string[];
  func?: (...args: unknown[]) => unknown;
  args?: unknown[];
}
let pages: Map<number, Page>;
let launches: { tabId: number; config: EngineLaunchOptions | undefined }[];
let beforeInjection: ((injection: Injection) => void) | undefined;
function pageFor(tabId = 41): Page {
  let page = pages.get(tabId);
  if (!page) {
    page = {
      url: "https://avis2.taxes.gov.az/member/tasks",
      __AVIS_EXTENSION_RUNNING__: false,
      __AVIS_EXTENSION_STOP__: false,
      __AVIS_EXTENSION_DOCUMENT__: "00000000-0000-4000-8000-000000000041",
      __AVIS_EXTENSION_RUN__: "00000000-0000-4000-8000-000000000042",
      __AVIS_TASKTYPE_BADGES_V1__: { scan: vi.fn() },
    };
    pages.set(tabId, page);
  }
  return page;
}
beforeEach(() => {
  vi.clearAllMocks();
  pages = new Map();
  launches = [];
  beforeInjection = undefined;
  vi.stubGlobal("localStorage", {
    getItem: () => "eyJ0ZXN0.eyJ0ZXN0.c2lnbmF0dXJl",
  });
  fixture.api.storage.local.set.mockResolvedValue(undefined);
  fixture.api.tabs.get.mockImplementation(async (tabId: number) => ({
    id: tabId,
    url: pageFor(tabId).url,
  }));
  fixture.api.scripting.executeScript.mockImplementation(
    async (injection: Injection) => {
      const page = pageFor(injection.target.tabId);
      if (
        injection.target.documentIds &&
        !injection.target.documentIds.includes(
          page.__AVIS_EXTENSION_DOCUMENT__ ?? "original-document",
        )
      )
        throw new Error("Document no longer exists");
      vi.stubGlobal("window", page);
      vi.stubGlobal("location", new URL(page.url));
      beforeInjection?.(injection);
      if (injection.files?.[0] === "/console.js") {
        page.__AVIS_EXTENSION_LAUNCH__ = async (config) => {
          if (page.__AVIS_EXTENSION_RUNNING__)
            return {
              started: false,
              error: "Bu AVIS tabında emal artıq davam edir.",
            };
          page.__AVIS_EXTENSION_CONFIG__ = config;
          page.__AVIS_EXTENSION_RUNNING__ = true;
          launches.push({
            tabId: injection.target.tabId,
            config: structuredClone(page.__AVIS_EXTENSION_CONFIG__),
          });
          return { started: true };
        };
        return [{ result: undefined }];
      }
      return [
        {
          result: await injection.func?.(...(injection.args ?? [])),
          documentId: page.__AVIS_EXTENSION_DOCUMENT__,
        },
      ];
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("current audit: serialized launches (2)", () => {
  it("rejects navigation to a replacement document between preparing and launching", async () => {
    beforeInjection = (injection) => {
      if (injection.files?.[0] === "/console.js") {
        pageFor().__AVIS_EXTENSION_DOCUMENT__ = "replacement-document";
        pageFor().__AVIS_EXTENSION_CONFIG__ = undefined;
      }
    };
    await expect(startProcessing(41, DEFAULT_SETTINGS)).rejects.toThrow();
    expect(launches).toEqual([]);
  });
  it("uses the platform document target when the browser returns one", async () => {
    await startProcessing(41, DEFAULT_SETTINGS);
    const probe = fixture.api.scripting.executeScript.mock
      .calls[0]?.[0] as Injection;
    expect(probe.target.documentIds).toBeUndefined();
    const subsequent = fixture.api.scripting.executeScript.mock.calls
      .slice(1)
      .map(([injection]) => injection as Injection);
    expect(
      subsequent.every(
        (injection) => injection.target.documentIds?.length === 1,
      ),
    ).toBe(true);
  });
  it("rejects a concurrent start before saving or injecting the losing settings", async () => {
    const first = {
      ...DEFAULT_SETTINGS,
      taskTypes: ["AdminDocReview"] as const,
      allTasks: false,
      maxTasks: 1,
    };
    const second = {
      ...DEFAULT_SETTINGS,
      taskTypes: ["ExamineDoc"] as const,
      allTasks: true,
    };
    const outcomes = await Promise.allSettled([
      startProcessing(41, { ...first, taskTypes: [...first.taskTypes] }),
      startProcessing(41, { ...second, taskTypes: [...second.taskTypes] }),
    ]);
    expect(outcomes.map((outcome) => outcome.status)).toEqual([
      "fulfilled",
      "rejected",
    ]);
    expect(launches).toEqual([
      {
        tabId: 41,
        config: {
          taskTypes: ["AdminDocReview"],
          maxTasks: 1,
          intervalMs: 1000,
        },
      },
    ]);
    expect(fixture.api.storage.local.set).toHaveBeenCalledExactlyOnceWith({
      avisSettings: first,
    });
  });
  it("keeps independent target tabs independent", async () => {
    await Promise.all([
      startProcessing(41, DEFAULT_SETTINGS),
      startProcessing(42, DEFAULT_SETTINGS),
    ]);
    expect(launches.map((launch) => launch.tabId).sort()).toEqual([41, 42]);
  });
  it("releases the launch lock after an error", async () => {
    fixture.api.storage.local.set.mockRejectedValueOnce(
      new Error("storage unavailable"),
    );
    await expect(startProcessing(41, DEFAULT_SETTINGS)).rejects.toThrow(
      "storage unavailable",
    );
    await expect(
      startProcessing(41, DEFAULT_SETTINGS),
    ).resolves.toBeUndefined();
    expect(launches).toHaveLength(1);
  });
  it("does not reset a stop flag or overwrite config when a run starts before config injection", async () => {
    const page = pageFor();
    const original = {
      taskTypes: ["ExamineDoc"],
      maxTasks: 1,
      intervalMs: 100,
    };
    page.__AVIS_EXTENSION_CONFIG__ = original;
    beforeInjection = (injection) => {
      if (injection.files?.[0] === "/download-bridge.js") {
        page.__AVIS_EXTENSION_RUNNING__ = true;
        page.__AVIS_EXTENSION_STOP__ = true;
      }
    };
    await expect(startProcessing(41, DEFAULT_SETTINGS)).rejects.toThrow(
      "artıq davam edir",
    );
    expect(page.__AVIS_EXTENSION_STOP__).toBe(true);
    expect(page.__AVIS_EXTENSION_CONFIG__).toEqual(original);
    expect(launches).toEqual([]);
  });
});

describe("current audit: SPA run control (5)", () => {
  it("keeps the running status and safe stop on a different AVIS route", async () => {
    const page = pageFor();
    page.url = "https://avis2.taxes.gov.az/member/home";
    page.__AVIS_EXTENSION_RUNNING__ = true;
    await expect(getPortalStatus(41)).resolves.toMatchObject({
      isAvisPage: true,
      isTasksPage: false,
      running: true,
      error: null,
    });
    await requestSafeStop(
      41,
      page.__AVIS_EXTENSION_DOCUMENT__!,
      page.__AVIS_EXTENSION_RUN__!,
    );
    await expect(getPortalStatus(41)).resolves.toMatchObject({
      running: true,
      stopRequested: true,
    });
    expect(page.__AVIS_EXTENSION_STOP__).toBe(true);
  });
  it("rejects a stale run identity without touching the page", async () => {
    const page = pageFor();
    page.__AVIS_EXTENSION_RUNNING__ = true;
    await expect(
      requestSafeStop(
        41,
        page.__AVIS_EXTENSION_DOCUMENT__!,
        "00000000-0000-4000-8000-000000000099",
      ),
    ).rejects.toThrow("emal kimliyi dəyişib");
    expect(page.__AVIS_EXTENSION_STOP__).toBe(false);
  });
  it("still refuses to start a new run outside the tasks page", async () => {
    pageFor().url = "https://avis2.taxes.gov.az/member/home";
    await expect(startProcessing(41, DEFAULT_SETTINGS)).rejects.toThrow(
      "/member/tasks",
    );
    expect(fixture.api.storage.local.set).not.toHaveBeenCalled();
    expect(launches).toEqual([]);
  });
  it("never probes an unrelated origin", async () => {
    pageFor().url = "https://example.invalid/member/tasks";
    await expect(getPortalStatus(41)).resolves.toMatchObject({
      isAvisPage: false,
      running: false,
    });
    expect(fixture.api.scripting.executeScript).not.toHaveBeenCalled();
  });
});
