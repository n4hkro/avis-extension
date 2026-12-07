import { webcrypto } from "node:crypto";
import { Script } from "node:vm";
import { JSDOM, VirtualConsole } from "jsdom";
import type {
  Attachment,
  EngineLaunchOptions,
  EngineLaunchResult,
  EngineRun,
  ExtensionState,
  PortalId,
  PreflightReport,
  UnknownTaskGroup,
} from "../../src/features/task-processing/engine-types";
import { pdfDocument } from "../fixtures/pdf-document";
import { entrypointCode, upstreamCode } from "./source";

export interface FixtureResponse {
  status?: number;
  json?: unknown;
  body?: string | Uint8Array<ArrayBuffer>;
  contentType?: string;
  headers?: Record<string, string>;
  throwError?: string;
  reportedBlobSize?: number;
  stallBody?: boolean;
}

export interface FixtureFile {
  id: PortalId;
  name: string;
  body?: string | Uint8Array<ArrayBuffer>;
  contentType?: string;
  status?: number;
  reportedBlobSize?: number;
  headers?: Record<string, string>;
}

export interface TaskFixture {
  taskType: string;
  taskId?: string;
  documentId?: string;
  taskNumber?: PortalId | null;
  title?: string;
  files?: FixtureFile[];
  attachments?: Attachment[];
  alreadyRead?: boolean;
  initialDownloaded?: boolean;
  reviewComplete?: boolean;
  readActionAvailable?: boolean;
  neverConfirmDownloaded?: boolean;
  neverConfirmRead?: boolean;
  readOnStatusCall?: number;
  keySource?: "dom" | "react-props" | "react-fiber" | "parent";
  duplicateRows?: number;
  rowStyle?: string;
  hidden?: boolean;
  ariaHidden?: boolean;
  inert?: boolean;
}

export interface EngineScenario {
  tasks?: TaskFixture[];
  config?: EngineLaunchOptions | null;
  token?: string | null;
  path?: string;
  alreadyRunning?: boolean;
  webpack?: "missing" | "missing-module" | "missing-generator";
  responses?: Record<string, FixtureResponse[]>;
  stopAtRequest?: string;
  stopAtOccurrence?: number;
  downloadError?: string;
  downloadStartError?: string;
  cancelDownload?: boolean;
  blockPageDownloads?: boolean;
  timeoutAtRequest?: string;
  refreshTokenAtRequest?: { path: string; token: string | null };
  taskTypeBadges?: boolean;
  preparePage?: (window: Window) => void;
}

export interface RecordedRequest {
  method: string;
  path: string;
  headers: Record<string, string>;
  body: string | null;
  credentials: RequestCredentials | undefined;
  cache: RequestCache | undefined;
  redirect: RequestRedirect | undefined;
}

export interface EngineExecution {
  requests: RecordedRequest[];
  downloads: { name: string; href: string }[];
  delays: number[];
  logs: unknown[];
  report: EngineRun | null;
  preflight: PreflightReport | null;
  state: ExtensionState | null;
  unknown: UnknownTaskGroup[] | null;
  notice: string | null;
  running: boolean;
  stop: boolean;
  aliasesRetained: boolean;
  downloadResultsRetained: boolean;
  launch: EngineLaunchResult | null;
}

interface RuntimeTask {
  fixture: TaskFixture;
  taskId: string;
  documentId: string;
  taskNumber: PortalId | null;
  attachments: Attachment[];
  files: FixtureFile[];
  downloaded: boolean;
  read: boolean;
  statusCalls: number;
  fetched: Set<string>;
}

export function tokenFixture(claims: Record<string, unknown> = {}): string {
  return [
    Buffer.from('{"alg":"fixture"}').toString("base64url"),
    Buffer.from(
      JSON.stringify({
        iss: "fixture",
        sub: "fixture-user",
        fin: "fixture-fin",
        sessionId: "fixture-session",
        ...claims,
      }),
    ).toString("base64url"),
    "c2lnbmF0dXJl",
  ].join(".");
}
export const fakeToken = tokenFixture();
const frozenTime = "2026-12-03T16:00:00.000Z";
const origin = "https://avis2.taxes.gov.az";
let compiledEngine: string | undefined;

export function serializable<T>(value: T): T {
  const json = JSON.stringify(value, (_key, child: unknown) => {
    if (
      /\[object (?:Error|DOMException)\]/.test(
        Object.prototype.toString.call(child),
      )
    ) {
      const error = child as { name?: string; message?: string };
      return { name: error.name, message: error.message };
    }
    return child;
  });
  return json === undefined ? value : (JSON.parse(json) as T);
}

export function fixtureResponse(value: FixtureResponse): Response {
  if (value.throwError) throw new Error(value.throwError);
  const status = value.status ?? 200;
  const headers = new Headers(value.headers);
  if (value.contentType) headers.set("content-type", value.contentType);
  if (value.reportedBlobSize !== undefined)
    headers.set("content-length", String(value.reportedBlobSize));
  const isJson = Object.hasOwn(value, "json");
  if (!headers.has("content-type") && isJson) {
    headers.set("content-type", "application/json");
  }
  const body = isJson ? JSON.stringify(value.json) : (value.body ?? "");
  const response = new Response(
    status === 204 || status === 304
      ? null
      : value.stallBody
        ? new ReadableStream()
        : body,
    { status, headers },
  );
  if (value.reportedBlobSize !== undefined) {
    const readBlob = response.blob.bind(response);
    response.blob = async () => {
      const blob = await readBlob();
      Object.defineProperty(blob, "size", { value: value.reportedBlobSize });
      return blob;
    };
  }
  return response;
}

/** Model a persistent server transition at an operation, independent of polls. */
export function respondAfterRequest(
  trigger: string,
  target: string,
  reply: FixtureResponse,
): (window: Window) => void {
  return (window) => {
    const original = window.fetch;
    let triggered = false;
    window.fetch = async (...args) => {
      const url = new URL(String(args[0]), window.location.origin);
      const key = `${args[1]?.method ?? "GET"} ${url.pathname}${url.search}`;
      const response = await original(...args);
      if (key === trigger) triggered = true;
      return triggered && key === target ? fixtureResponse(reply) : response;
    };
  };
}

function prepareTasks(fixtures: TaskFixture[]): RuntimeTask[] {
  return fixtures.map((fixture, index) => {
    const taskId = fixture.taskId ?? "task-" + (index + 1);
    const files = fixture.files ?? [
      {
        id: "file-" + (index + 1),
        name: "notice.pdf",
        body: pdfDocument(),
      },
    ];
    const attachments =
      fixture.attachments ??
      files.map((file, fileIndex) => ({
        fileId: file.id,
        name: file.name,
        main: fileIndex === 0,
        attachmentType:
          fixture.taskType === "AdminDocReview" && fileIndex === 0
            ? "MAIN_SIGN"
            : "EXTRA",
      }));
    return {
      fixture,
      taskId,
      documentId: fixture.documentId ?? "document-" + (index + 1),
      taskNumber:
        fixture.taskNumber === undefined
          ? "number-" + taskId
          : fixture.taskNumber,
      attachments,
      files,
      downloaded: fixture.initialDownloaded ?? false,
      read: fixture.alreadyRead ?? false,
      statusCalls: 0,
      fetched: new Set<string>(),
    };
  });
}

function statusPath(task: RuntimeTask): string | undefined {
  const taskId = encodeURIComponent(task.taskId);
  const routes: Record<string, string> = {
    AdminDocReview:
      "/api/order/public/v1/tasks/exec/review/" +
      encodeURIComponent(String(task.taskNumber)),
    ExamineDoc:
      "/api/karg/public/v1/incoming/tasks/exec/" + taskId + "/readTaskInfo",
    IntDocExamine: "/api/internal/public/v1/tasks/acquaintce/" + taskId,
    OutDocExamine: "/api/outgoing/public/v1/tasks/acquaintance/" + taskId,
  };
  return routes[task.fixture.taskType];
}

function attachmentsPath(task: RuntimeTask): string | undefined {
  const documentId = encodeURIComponent(task.documentId);
  const routes: Record<string, string> = {
    AdminDocReview:
      "/api/order/public/v1/primary/" + documentId + "/attachmentFiles",
    ExamineDoc:
      "/api/karg/public/v1/incoming/documents/" +
      documentId +
      "/attachmentFiles",
    IntDocExamine:
      "/api/internal/public/v1/documents/" + documentId + "/attachmentFiles",
    OutDocExamine:
      "/api/outgoing/public/v1/documents/" + documentId + "/attachmentFiles",
  };
  return routes[task.fixture.taskType];
}

/** No request leaves this in-memory portal. Unknown routes are rejected. */
export async function runEngine(
  scenario: EngineScenario,
  variant: "upstream" | "typescript" = "typescript",
): Promise<EngineExecution> {
  const dom = new JSDOM(
    "<!doctype html><html><head></head><body><table><tbody></tbody></table></body></html>",
    {
      url: origin + (scenario.path ?? "/member/tasks"),
      runScripts: "outside-only",
      virtualConsole: new VirtualConsole(),
    },
  );
  const window = dom.window;
  const globals = window as unknown as Record<string, unknown>;
  const tasks = prepareTasks(scenario.tasks ?? []);
  const requests: RecordedRequest[] = [];
  const downloads: EngineExecution["downloads"] = [];
  const delays: number[] = [];
  const logs: unknown[] = [];
  const overrides = new Map(
    Object.entries(scenario.responses ?? {}).map(([key, values]) => [
      key,
      [...values],
    ]),
  );

  Object.defineProperty(window.HTMLElement.prototype, "innerText", {
    configurable: true,
    get(this: HTMLElement) {
      return this.textContent;
    },
    set(this: HTMLElement, value: string) {
      this.textContent = value;
    },
  });
  const tbody = window.document.querySelector("tbody")!;
  for (const task of tasks) {
    for (
      let rowIndex = 0;
      rowIndex <= (task.fixture.duplicateRows ?? 0);
      rowIndex++
    ) {
      const row = window.document.createElement("tr");
      if (task.fixture.rowStyle)
        row.setAttribute("style", task.fixture.rowStyle);
      row.hidden = task.fixture.hidden ?? false;
      if (task.fixture.ariaHidden) row.setAttribute("aria-hidden", "true");
      if (task.fixture.inert) row.setAttribute("inert", "");
      const cell = window.document.createElement("td");
      cell.setAttribute("data-testid", "name-" + task.taskId);
      cell.textContent =
        task.fixture.title ?? task.fixture.taskType + " notice";
      if (scenario.taskTypeBadges) {
        const badge = window.document.createElement("span");
        badge.setAttribute("data-avis-tasktype-badge", "true");
        badge.className = "avis-tasktype-badge";
        badge.textContent = task.fixture.taskType.toLowerCase();
        cell.prepend(badge);
      }
      row.appendChild(cell);
      const key = [
        task.fixture.taskType,
        task.documentId,
        task.taskId,
        "NEW",
      ].join("#");
      if (task.fixture.keySource === "react-props") {
        Object.assign(row, { __reactProps$fixture: { "data-row-key": key } });
      } else if (task.fixture.keySource === "react-fiber") {
        Object.assign(row, {
          __reactFiber$fixture: {
            return: { memoizedProps: { recordKey: key } },
          },
        });
      } else if (task.fixture.keySource === "parent") {
        Object.assign(cell, { __reactProps$fixture: { rowKey: key } });
        cell.setAttribute("data-testid", "row-" + task.taskId);
      } else {
        row.setAttribute("data-row-key", key);
      }
      tbody.appendChild(row);
    }
  }

  class FixtureDate extends Date {
    constructor(value?: string | number) {
      super(value ?? frozenTime);
    }
    static override now() {
      return Date.parse(frozenTime);
    }
  }
  let timerId = 0;
  const realTimers = new Map<number, ReturnType<typeof setTimeout>>();
  Object.assign(globals, {
    Blob,
    Response,
    Request,
    Headers,
    TextDecoder,
    TextEncoder,
    Uint8Array,
    Uint32Array,
    ArrayBuffer,
    DataView,
    DecompressionStream,
    AbortController,
    Date: FixtureDate,
    setTimeout: (
      callback: (...args: unknown[]) => void,
      ms = 0,
      ...args: unknown[]
    ) => {
      delays.push(ms);
      if (callback.name === "avisTimeout") {
        const last = requests.at(-1);
        const accelerate =
          scenario.timeoutAtRequest === `${last?.method} ${last?.path}`;
        const id = ++timerId;
        realTimers.set(
          id,
          setTimeout(() => callback(...args), accelerate ? 0 : ms),
        );
        return id;
      }
      queueMicrotask(() => callback(...args));
      return ++timerId;
    },
    clearTimeout: (id: number) => {
      clearTimeout(realTimers.get(id));
      realTimers.delete(id);
    },
  });
  Object.defineProperty(window, "crypto", {
    value: webcrypto,
    configurable: true,
  });
  for (const name of ["log", "warn", "error", "table"] as const) {
    window.console[name] = (...args: unknown[]) => {
      logs.push(serializable([name, ...args]));
    };
  }
  let blobId = 0;
  window.URL.createObjectURL = () => "blob:avis-fixture/" + ++blobId;
  window.URL.revokeObjectURL = () => {};
  Object.defineProperty(window.HTMLAnchorElement.prototype, "click", {
    value(this: HTMLAnchorElement) {
      if (scenario.blockPageDownloads)
        throw new Error("Synthetic page downloads are blocked");
      if (!scenario.cancelDownload)
        downloads.push({ name: this.download, href: this.href });
    },
  });
  window.postMessage = (message: unknown) => {
    const envelope = message as {
      channel?: string;
      id?: string;
      request?: { type?: string; url?: string; fileName?: string };
    };
    if (envelope.channel !== "avis-download-request") return;
    const failure =
      envelope.request?.type === "download/wait"
        ? (scenario.downloadError ??
          (scenario.cancelDownload ? "Brauzer endirməni başlatmadı." : null))
        : envelope.request?.type === "download/start"
          ? (scenario.downloadStartError ?? null)
          : null;
    if (
      envelope.request?.type === "download/start" &&
      !failure &&
      !scenario.cancelDownload
    )
      downloads.push({
        name: envelope.request.fileName ?? "",
        href: envelope.request.url ?? "",
      });
    const reply = failure
      ? { ok: false, error: failure }
      : {
          ok: true,
          data:
            envelope.request?.type === "download/prepare" ||
            envelope.request?.type === "download/start"
              ? { ticket: "00000000-0000-4000-8000-000000000001" }
              : { id: downloads.length, fileName: downloads.at(-1)?.name },
        };
    queueMicrotask(() =>
      window.dispatchEvent(
        new window.MessageEvent("message", {
          source: window as unknown as Window,
          origin,
          data: { channel: "avis-download-reply", id: envelope.id, reply },
        }),
      ),
    );
  };
  const token = scenario.token === undefined ? fakeToken : scenario.token;
  if (token !== null) window.localStorage.setItem("aztax-jwt", token);
  globals.__AVIS_EXTENSION_CONFIG__ =
    scenario.config === undefined
      ? {
          taskTypes: [
            "AdminDocReview",
            "ExamineDoc",
            "IntDocExamine",
            "OutDocExamine",
          ],
          maxTasks: 0,
          intervalMs: 100,
        }
      : scenario.config;
  globals.__AVIS_EXTENSION_RUNNING__ = scenario.alreadyRunning ?? false;

  let requestId = 0;
  if (scenario.webpack !== "missing") {
    const chunks: unknown[] = [];
    Object.defineProperty(chunks, "push", {
      value(
        payload: [unknown, unknown, (runtime: (id: number) => unknown) => void],
      ) {
        payload[2]((id) => {
          if (id !== 90205 || scenario.webpack === "missing-module") {
            throw new Error("Fixture request ID module unavailable");
          }
          return scenario.webpack === "missing-generator"
            ? {}
            : { _3: () => "fixture-request-" + ++requestId };
        });
        return 1;
      },
    });
    globals.webpackChunkavisFixture = chunks;
  }

  const defaultResponse = (method: string, url: URL): FixtureResponse => {
    const path = url.pathname;
    for (const task of tasks) {
      const taskId = encodeURIComponent(task.taskId);
      const taskNumber = encodeURIComponent(String(task.taskNumber));
      if (
        method === "GET" &&
        path === "/api/task-management/public/v1/task/" + taskId
      ) {
        return {
          json: {
            task: {
              taskNumber: task.taskNumber,
              status: task.read ? "READ" : "NEW",
              isNew: !task.read,
              isErroneous: false,
              lastAction: {
                code: task.read ? "READ" : "CREATED",
                actionTs: frozenTime,
              },
            },
          },
        };
      }
      if (
        method === "GET" &&
        path ===
          "/api/order/public/v1/tasks/adminDocReview/" + taskNumber + "/actions"
      ) {
        return {
          json: {
            reviewComplete: task.fixture.reviewComplete ?? true,
            sendForReaders: true,
          },
        };
      }
      if (method === "GET" && path === statusPath(task)) {
        task.statusCalls++;
        if (
          task.fixture.readOnStatusCall &&
          task.statusCalls >= task.fixture.readOnStatusCall
        )
          task.read = true;
        const downloaded = task.fixture.neverConfirmDownloaded
          ? false
          : task.downloaded;
        return {
          json: {
            ...(task.fixture.taskType === "OutDocExamine"
              ? { isDownloaded: downloaded }
              : { downloaded }),
            isRead: task.read,
            task: {
              taskNumber:
                task.fixture.taskType === "AdminDocReview"
                  ? task.taskNumber
                  : task.taskId,
              status: task.read ? "READ" : "NEW",
              type: task.fixture.taskType,
            },
          },
        };
      }
      const readActions: Record<string, { path: string; key: string }> = {
        ExamineDoc: {
          path: "/api/karg/public/v1/examineDoc/" + taskId + "/actions",
          key: "examine",
        },
        IntDocExamine: {
          path:
            "/api/internal/public/v1/tasks/intDocExamine/" +
            taskId +
            "/actions",
          key: "read",
        },
        OutDocExamine: {
          path: "/api/outgoing/public/v1/outDocExamine/" + taskId + "/actions",
          key: "examine",
        },
      };
      const readAction = readActions[task.fixture.taskType];
      if (method === "GET" && readAction && path === readAction.path)
        return {
          json: { [readAction.key]: task.fixture.readActionAvailable ?? true },
        };
      if (method === "GET" && path === attachmentsPath(task)) {
        return {
          json:
            task.fixture.taskType === "AdminDocReview"
              ? task.attachments
              : { attachmentFiles: task.attachments },
        };
      }
      if (
        method === "PUT" &&
        path === "/api/order/public/v1/tasks/review/downloaded/" + taskNumber
      ) {
        task.downloaded = true;
        return { status: 204 };
      }
      const readMutations: Record<string, string> = {
        AdminDocReview:
          "PUT /api/order/public/v1/tasks/review/complete/" + taskNumber,
        ExamineDoc:
          "POST /api/karg/public/v1/incoming/tasks/exec/" +
          taskId +
          "/markAsRead",
        IntDocExamine:
          "POST /api/internal/public/v1/tasks/acquaintce/" +
          taskId +
          "/markAsRead",
        OutDocExamine:
          "POST /api/outgoing/public/v1/tasks/acquaintance/" +
          taskId +
          "/markAsRead",
      };
      if (method + " " + path === readMutations[task.fixture.taskType]) {
        if (!task.fixture.neverConfirmRead) task.read = true;
        return { status: 204 };
      }
      if (method === "GET" && path === "/api/file-storage/public/v2/file") {
        const fileId = url.searchParams.get("fileId");
        const file = task.files.find(
          (candidate) => String(candidate.id) === fileId,
        );
        if (!file) continue;
        if ((file.status ?? 200) < 300) {
          task.fetched.add(String(file.id));
          if (task.fixture.taskType !== "AdminDocReview") {
            task.downloaded = task.attachments.every((attachment) =>
              task.fetched.has(String(attachment.fileId ?? attachment.id)),
            );
          }
        }
        return {
          status: file.status,
          body: file.body ?? pdfDocument(),
          contentType: file.contentType ?? "application/octet-stream",
          reportedBlobSize: file.reportedBlobSize,
          headers: file.headers,
        };
      }
    }
    throw new Error(
      "Unmocked portal request: " + method + " " + path + url.search,
    );
  };

  globals.fetch = async (input: string | URL, options: RequestInit = {}) => {
    const url = new URL(String(input));
    if (url.origin !== origin)
      throw new Error("External network is disabled in the fixture.");
    const method = options.method ?? "GET";
    const path = url.pathname + url.search;
    const key = method + " " + path;
    requests.push({
      method,
      path,
      headers: Object.fromEntries(new Headers(options.headers)),
      body: options.body === undefined ? null : String(options.body),
      credentials: options.credentials,
      cache: options.cache,
      redirect: options.redirect,
    });
    const override = overrides.get(key)?.shift();
    if (scenario.timeoutAtRequest === key && !override?.stallBody) {
      return new Promise<Response>((_resolve, reject) => {
        options.signal?.addEventListener(
          "abort",
          () => reject(new Error("Fixture request aborted")),
          { once: true },
        );
      });
    }
    const response = fixtureResponse(override ?? defaultResponse(method, url));
    if (
      scenario.stopAtRequest === key &&
      requests.filter((request) => request.method + " " + request.path === key)
        .length === (scenario.stopAtOccurrence ?? 1)
    )
      globals.__AVIS_EXTENSION_STOP__ = true;
    if (scenario.refreshTokenAtRequest?.path === key) {
      if (scenario.refreshTokenAtRequest.token === null)
        window.localStorage.removeItem("aztax-jwt");
      else
        window.localStorage.setItem(
          "aztax-jwt",
          scenario.refreshTokenAtRequest.token,
        );
    }
    return response;
  };

  try {
    scenario.preparePage?.(window as unknown as Window);
    compiledEngine ??= entrypointCode("engine");
    const code =
      variant === "upstream" ? upstreamCode("engine") : compiledEngine;
    const result: unknown = new Script(code, {
      filename: "engine-under-test.js",
    }).runInContext(dom.getInternalVMContext(), { timeout: 10_000 });
    const launch = (await result) as EngineLaunchResult | undefined;
    await globals.__AVIS_EXTENSION_COMPLETION__;
    const report = (globals.__AVIS_V11_RUN__ as EngineRun | undefined) ?? null;
    const aliases = [
      "__KARG_V3_RUN__",
      "__AVIS_V6_RUN__",
      "__AVIS_V7_RUN__",
      "__AVIS_V8_RUN__",
      "__AVIS_V9_RUN__",
      "__AVIS_V10_RUN__",
    ];
    return serializable({
      requests,
      downloads,
      delays,
      logs,
      report,
      preflight:
        (globals.__AVIS_V4_PREFLIGHT__ as PreflightReport | undefined) ?? null,
      state:
        (globals.__AVIS_EXTENSION_STATE__ as ExtensionState | undefined) ??
        null,
      unknown:
        (globals.__AVIS_V8_UNKNOWN_TYPES__ as UnknownTaskGroup[] | undefined) ??
        null,
      notice:
        window.document.getElementById("avis-unknown-tasktype-notice")
          ?.outerHTML ?? null,
      running: globals.__AVIS_EXTENSION_RUNNING__ === true,
      stop: globals.__AVIS_EXTENSION_STOP__ === true,
      aliasesRetained:
        report !== null && aliases.every((name) => globals[name] === report),
      downloadResultsRetained:
        report !== null && globals.documentDownloadResults === report.results,
      launch: launch ?? null,
    });
  } finally {
    for (const timer of realTimers.values()) clearTimeout(timer);
    window.close();
  }
}
