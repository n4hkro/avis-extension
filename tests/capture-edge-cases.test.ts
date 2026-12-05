import { describe, expect, it } from "vitest";
import { runBadges } from "./helpers/badge-harness";
import { fakeToken, runEngine, tokenFixture } from "./helpers/engine-harness";

const status = "/api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo";
const actions = "/api/karg/public/v1/examineDoc/task-1/actions";
const attachments =
  "/api/karg/public/v1/incoming/documents/document-1/attachmentFiles";
const read = "/api/karg/public/v1/incoming/tasks/exec/task-1/markAsRead";
const filePath = "/api/file-storage/public/v2/file?fileId=file-1";
const later = { taskType: "ExamineDoc", taskId: "later-task" };

describe("capture review: exact JSON bytes", () => {
  it.each([
    { path: "GET " + status, json: { downloaded: false, isRead: false } },
    { path: "GET " + actions, json: { examine: true } },
    {
      path: "GET " + attachments,
      json: {
        attachmentFiles: [
          {
            fileId: "file-1",
            name: "notice.pdf",
            main: true,
            attachmentType: "EXTRA",
          },
        ],
      },
    },
    { path: "POST " + read, json: {} },
  ])("rejects malformed UTF-8 at $path", async ({ path, json }) => {
    const bytes = new TextEncoder().encode(
      JSON.stringify({ ...json, note: "~" }),
    );
    bytes[bytes.indexOf(0x7e)] = 0xff;
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }, later],
      responses: {
        [path]: [{ body: bytes, contentType: "application/json" }],
      },
    });
    expect(result.report?.results[0]?.error).toContain("UTF-8");
    expect(result.report?.results[0]?.readConfirmation).toBeNull();
    expect(
      result.requests.some((request) => /later-task/.test(request.path)),
    ).toBe(false);
    if (path === "GET " + status || path === "GET " + attachments)
      expect(result.downloads).toEqual([]);
  });
});

describe("capture review: HTTP file names", () => {
  it.each([
    "attachment; filename*=UTF-8'az'unsigned.adoc",
    "attachment; filename=\"unsigned.adoc\"; filename*=UTF-8''download.bin",
    'attachment; filename="unsigned;document.adoc"',
    'attachment; filename="unsigned\\"document.adoc"',
  ])("checks the complete format requirement in %s", async (disposition) => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [
            {
              id: "file-1",
              name: "download.bin",
              body: "not a signed container",
              headers: { "content-disposition": disposition },
            },
          ],
        },
        later,
      ],
    });
    expect(result.report?.results[0]?.status).toBe("DOWNLOAD_INCOMPLETE");
    expect(result.downloads).toEqual([]);
    expect(result.requests.every((request) => request.method === "GET")).toBe(
      true,
    );
    expect(
      result.requests.some((request) => /later-task/.test(request.path)),
    ).toBe(false);
  });

  it.each([
    "attachment; filename*=UTF-8''bad%FF.adoc; filename=download.bin",
    "attachment; filename*=unsupported''unsigned.adoc; filename=download.bin",
    "attachment; filename=download.bin; filename=unsigned.adoc",
    "attachment; filename*=UTF-8''download.bin; filename*=UTF-8''unsigned.adoc",
  ])("rejects ambiguous or undecodable file names: %s", async (disposition) => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [
            {
              id: "file-1",
              name: "download.bin",
              body: "ordinary bytes",
              headers: { "content-disposition": disposition },
            },
          ],
        },
      ],
    });
    expect(result.report?.results[0]?.error).toContain("Content-Disposition");
    expect(result.downloads).toEqual([]);
    expect(result.requests.some((request) => request.method !== "GET")).toBe(
      false,
    );
  });

  it.each([
    {
      disposition: "attachment; filename*=UTF-8'az'%C6%8Flav%C9%99.pdf",
      name: "Əlavə.pdf",
    },
    {
      disposition: 'attachment; filename="report;final.pdf"',
      name: "report;final.pdf",
    },
    {
      disposition: "attachment; filename*=ISO-8859-1''caf%E9.pdf",
      name: "café.pdf",
    },
  ])("preserves the decoded filename $name", async ({ disposition, name }) => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          attachments: [{ fileId: "file-1" }],
          files: [
            {
              id: "file-1",
              name: "fixture.bin",
              headers: { "content-disposition": disposition },
            },
          ],
        },
      ],
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    expect(result.downloads.map((download) => download.name)).toEqual([name]);
  });
});

describe("capture review: session continuity", () => {
  it.each(["aztax-jwt", "session-id", null])(
    "remembers another tab's transient change to %s even after storage is restored",
    async (key) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc" }, later],
        preparePage(window) {
          window.localStorage.setItem("session-id", "fixture-login");
          const originalFetch = window.fetch;
          window.fetch = async (input, options) => {
            const response = await originalFetch(input, options);
            const url = new URL(String(input));
            if (url.pathname + url.search === filePath)
              window.dispatchEvent(
                new (window as Window & typeof globalThis).StorageEvent(
                  "storage",
                  {
                    key,
                    newValue:
                      key === "aztax-jwt"
                        ? tokenFixture({ sessionId: "other-login" })
                        : key === "session-id"
                          ? "other-login"
                          : null,
                    storageArea: window.localStorage,
                  },
                ),
              );
            return response;
          };
        },
      });
      expect(result.report?.results[0]?.error).toContain("sessiyası dəyişdi");
      expect(result.downloads).toEqual([]);
      expect(result.requests.some((request) => request.method !== "GET")).toBe(
        false,
      );
      expect(
        result.requests.filter((request) => request.path === filePath),
      ).toHaveLength(1);
      expect(
        result.requests.some((request) => /later-task/.test(request.path)),
      ).toBe(false);
    },
  );

  it("detects a changed refresh session while the JWT is unchanged", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      preparePage(window) {
        window.localStorage.setItem("session-id", "fixture-login");
        const originalFetch = window.fetch;
        window.fetch = async (input, options) => {
          const response = await originalFetch(input, options);
          if (new URL(String(input)).pathname === status)
            window.localStorage.setItem("session-id", "other-login");
          return response;
        };
      },
    });
    expect(result.report?.results[0]?.error).toContain("sessiyası dəyişdi");
    expect(result.requests).toHaveLength(1);
    expect(result.downloads).toEqual([]);
  });

  it("never retries a GET after observing a different login", async () => {
    let switched = false;
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      preparePage(window) {
        const originalFetch = window.fetch;
        const timeout = window.setTimeout.bind(window);
        window.setTimeout = (
          handler: TimerHandler,
          ms?: number,
          ...args: unknown[]
        ) => {
          if (ms === 900) window.localStorage.setItem("aztax-jwt", fakeToken);
          return timeout(handler, ms, ...args);
        };
        window.fetch = async (input, options) => {
          const response = await originalFetch(input, options);
          const url = new URL(String(input));
          if (!switched && url.pathname + url.search === filePath) {
            switched = true;
            window.localStorage.setItem(
              "aztax-jwt",
              tokenFixture({ sessionId: "other-login" }),
            );
          }
          return response;
        };
      },
    });
    expect(switched).toBe(true);
    expect(result.report?.results[0]?.error).toContain("sessiyası dəyişdi");
    expect(
      result.requests.filter((request) => request.path === filePath),
    ).toHaveLength(1);
    expect(result.downloads).toEqual([]);
    expect(result.requests.every((request) => request.method === "GET")).toBe(
      true,
    );
  });

  it("allows same-login storage events and detaches its observer after completion", async () => {
    const listeners = new Set<unknown>();
    const refreshed = tokenFixture({ exp: 1234 });
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      preparePage(window) {
        const add = window.addEventListener.bind(window);
        const remove = window.removeEventListener.bind(window);
        Object.defineProperty(window, "addEventListener", {
          value(
            type: string,
            listener: EventListenerOrEventListenerObject,
            options?: boolean | AddEventListenerOptions,
          ) {
            if (type === "storage") listeners.add(listener);
            add(type, listener, options);
          },
        });
        Object.defineProperty(window, "removeEventListener", {
          value(
            type: string,
            listener: EventListenerOrEventListenerObject,
            options?: boolean | EventListenerOptions,
          ) {
            if (type === "storage") listeners.delete(listener);
            remove(type, listener, options);
          },
        });
        const originalFetch = window.fetch;
        window.fetch = async (input, options) => {
          const response = await originalFetch(input, options);
          window.dispatchEvent(
            new (window as Window & typeof globalThis).StorageEvent("storage", {
              key: "aztax-jwt",
              oldValue: fakeToken,
              newValue: refreshed,
              storageArea: window.localStorage,
            }),
          );
          return response;
        };
      },
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    expect(listeners.size).toBe(0);
  });
});

describe("capture review: path identifiers", () => {
  it.each([
    "ExamineDoc#..#task-1#NEW",
    "ExamineDoc#document-1#..#NEW",
    "ExamineDoc#.#task-1#NEW",
    "ExamineDoc#document-1#.#NEW",
  ])("rejects dot segments before portal requests: %s", async (key) => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      preparePage(window) {
        window.document.querySelector("tr")!.setAttribute("data-row-key", key);
      },
    });
    expect(result.requests).toEqual([]);
    expect(result.downloads).toEqual([]);
  });

  it("does not label dot-segment keys as actionable tasks", async () => {
    const result = await runBadges({
      html: '<table><tr data-row-key="ExamineDoc#doc#..#NEW"><td>Notice</td></tr></table>',
    });
    expect(result.final.badges).toEqual([]);
  });

  it.each([".", ".."])(
    "rejects a resolved ORDER taskNumber of %s",
    async (taskNumber) => {
      const result = await runEngine({
        tasks: [{ taskType: "AdminDocReview", taskNumber }],
      });
      expect(result.report?.summary.outcome).toBe("error");
      expect(result.requests).toHaveLength(1);
      expect(result.downloads).toEqual([]);
    },
  );
});
