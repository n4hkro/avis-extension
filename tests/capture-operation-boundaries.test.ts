import { describe, expect, it } from "vitest";
import { runBadges } from "./helpers/badge-harness";
import { runEngine } from "./helpers/engine-harness";

// S02409 excludes busy tasks. Exercise changes between the captured API
// decision points with synthetic replies; these transitions are not captures.
const contracts = [
  {
    type: "AdminDocReview",
    status: "/api/order/public/v1/tasks/exec/review/task-1",
    manifest: "/api/order/public/v1/primary/document-1/attachmentFiles",
    actions: "/api/order/public/v1/tasks/adminDocReview/task-1/actions",
  },
  {
    type: "ExamineDoc",
    status: "/api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo",
    manifest:
      "/api/karg/public/v1/incoming/documents/document-1/attachmentFiles",
    actions: "/api/karg/public/v1/examineDoc/task-1/actions",
  },
  {
    type: "IntDocExamine",
    status: "/api/internal/public/v1/tasks/acquaintce/task-1",
    manifest: "/api/internal/public/v1/documents/document-1/attachmentFiles",
    actions: "/api/internal/public/v1/tasks/intDocExamine/task-1/actions",
  },
  {
    type: "OutDocExamine",
    status: "/api/outgoing/public/v1/tasks/acquaintance/task-1",
    manifest: "/api/outgoing/public/v1/documents/document-1/attachmentFiles",
    actions: "/api/outgoing/public/v1/outDocExamine/task-1/actions",
  },
];
const metadata = "/api/task-management/public/v1/task/task-1";
const filePath = "/api/file-storage/public/v2/file";
const later = { taskType: "ExamineDoc", taskId: "later-task" };

describe.each(contracts)("$type operation boundaries", (contract) => {
  it.each(["after-manifest", "during-file"])(
    "skips an externally read task %s even if the next reply would lag",
    async (stage) => {
      let observedRead = false;
      let fetchedFile = false;
      const result = await runEngine({
        tasks: [{ taskType: contract.type, taskNumber: "task-1" }, later],
        preparePage(window) {
          const original = window.fetch;
          let changed = false;
          window.fetch = async (...args) => {
            const path = new URL(String(args[0])).pathname;
            const response = await original(...args);
            const currentFile =
              path === filePath &&
              new URL(String(args[0])).searchParams.get("fileId") === "file-1";
            if (currentFile) fetchedFile = true;
            if (
              stage === "after-manifest"
                ? path === contract.manifest
                : currentFile
            )
              changed = true;
            if (
              changed &&
              !observedRead &&
              path ===
                (contract.type === "AdminDocReview"
                  ? metadata
                  : contract.status)
            ) {
              observedRead = true;
              const info = await response.json();
              return new Response(
                JSON.stringify({
                  ...info,
                  isRead: true,
                  familiarized: true,
                  downloaded: true,
                  isDownloaded: true,
                  task: { ...info.task, status: "READ" },
                }),
                { headers: { "content-type": "application/json" } },
              );
            }
            return response;
          };
        },
      });
      expect(observedRead).toBe(true);
      expect(fetchedFile).toBe(stage === "during-file");
      expect(result.report?.results[0]).toMatchObject({
        status: "ALREADY_READ",
        after: { isRead: true },
        readConfirmation: null,
      });
      expect(result.downloads).toHaveLength(1);
      expect(result.report?.summary).toMatchObject({
        outcome: "success",
        skippedAlreadyRead: 1,
        readMarkedTotal: 1,
      });
      expect(
        result.requests.filter(
          (request) =>
            request.method !== "GET" && request.path.includes("task-1"),
        ),
      ).toEqual([]);
    },
  );

  it.each([
    "after-manifest",
    "during-file",
    "between-files",
    "http-retry",
    "network-retry",
    "status-error",
    "identity-change",
  ])("halts at the next side effect when state changes %s", async (stage) => {
    let fileRequests = 0;
    const result = await runEngine({
      tasks: [
        {
          taskType: contract.type,
          taskNumber: "task-1",
          files: [
            { id: "first", name: "first.pdf" },
            { id: "second", name: "second.pdf" },
          ],
        },
        later,
      ],
      preparePage(window) {
        const originalFetch = window.fetch;
        const originalPost = window.postMessage;
        let changed = false;
        window.postMessage = (...args) => {
          const message = args[0] as { request?: { type?: string } };
          if (
            stage === "between-files" &&
            message.request?.type === "download/wait"
          )
            changed = true;
          originalPost(args[0], "*");
        };
        window.fetch = async (...args) => {
          const path = new URL(String(args[0])).pathname;
          if (path === filePath) {
            fileRequests++;
            if (fileRequests === 1) {
              if (stage === "http-retry") {
                changed = true;
                return new Response("", { status: 503 });
              }
              if (stage === "network-retry") {
                changed = true;
                throw new TypeError("Modeled connection loss");
              }
            }
          }
          const response = await originalFetch(...args);
          if (path === contract.manifest && stage === "after-manifest")
            changed = true;
          if (
            path === filePath &&
            ["during-file", "status-error", "identity-change"].includes(stage)
          )
            changed = true;
          const statusPath =
            contract.type === "AdminDocReview" ? metadata : contract.status;
          if (changed && path === statusPath) {
            if (stage === "status-error")
              return new Response("", { status: 403 });
            const info = await response.json();
            return new Response(
              JSON.stringify({
                ...info,
                task: {
                  ...info.task,
                  ...(stage === "identity-change"
                    ? { taskNumber: "replacement-task" }
                    : { status: "IN_PROGRESS" }),
                },
              }),
              { headers: { "content-type": "application/json" } },
            );
          }
          return response;
        };
      },
    });
    expect(result.report?.summary.outcome).toBe("error");
    expect(result.report?.results[0]?.error).toMatch(
      stage === "status-error"
        ? /403/
        : stage === "identity-change"
          ? /taskNumber/
          : /IN_PROGRESS/,
    );
    expect(fileRequests).toBe(stage === "after-manifest" ? 0 : 1);
    expect(result.downloads.map((download) => download.name)).toEqual(
      stage === "between-files" ? ["first.pdf"] : [],
    );
    expect(result.requests.every((request) => request.method === "GET")).toBe(
      true,
    );
    expect(
      result.requests.some((request) => request.path.includes("later-task")),
    ).toBe(false);
  });

  it.each(["manifest", "actions"] as const)(
    "honors a busy task reported by the %s response",
    async (resource) => {
      const result = await runEngine({
        tasks: [{ taskType: contract.type, taskNumber: "task-1" }, later],
        preparePage(window) {
          const original = window.fetch;
          window.fetch = async (...args) => {
            const response = await original(...args);
            const path = new URL(String(args[0])).pathname;
            if (path !== contract[resource]) return response;
            const data = await response.json();
            return new Response(
              JSON.stringify({
                ...(Array.isArray(data) ? { attachmentFiles: data } : data),
                task: {
                  taskNumber: "task-1",
                  type: contract.type,
                  status: "IN_PROGRESS",
                },
              }),
              { headers: { "content-type": "application/json" } },
            );
          };
        },
      });
      expect(result.report?.results[0]?.error).toContain("IN_PROGRESS");
      expect(result.downloads).toHaveLength(resource === "manifest" ? 0 : 1);
      expect(
        result.requests.some((request) =>
          /complete|markAsRead|later-task/.test(request.path),
        ),
      ).toBe(false);
    },
  );
});

describe("unambiguous task rows", () => {
  it.each([false, true])(
    "rejects duplicate DOM rows with conflicting status (busy first: %s)",
    async (busyFirst) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc", duplicateRows: 1 }],
        preparePage(window) {
          const rows = window.document.querySelectorAll("tr");
          rows[busyFirst ? 0 : 1]!.setAttribute(
            "data-row-key",
            "ExamineDoc#document-1#task-1#IN_PROGRESS",
          );
        },
      });
      expect(result.launch?.started).toBe(false);
      expect(result.state?.error).toContain("status");
      expect(result.requests).toEqual([]);
    },
  );

  it("rejects conflicting React status aliases without a DOM key", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc", keySource: "react-props" }],
      preparePage(window) {
        Object.assign(window.document.querySelector("tr")!, {
          __reactProps$fixture: {
            rowKey: "ExamineDoc#document-1#task-1#NEW",
            recordKey: "ExamineDoc#document-1#task-1#IN_PROGRESS",
          },
        });
      },
    });
    expect(result.launch?.started).toBe(false);
    expect(result.requests).toEqual([]);
  });

  it.each([false, true])(
    "requires one visible RcTable tbody (stale body hidden: %s)",
    async (hidden) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc", alreadyRead: true }],
        preparePage(window) {
          const table = window.document.querySelector("table")!;
          const root = window.document.createElement("div");
          root.className = "vis-table";
          root.dataset.testid = "task-table";
          table.replaceWith(root);
          root.innerHTML = '<div class="vis-table-body"></div>';
          root.firstElementChild!.append(table);
          const stale = window.document.createElement("tbody");
          stale.hidden = hidden;
          stale.innerHTML =
            '<tr data-row-key="ExamineDoc#stale-doc#stale-task#NEW"><td>Stale</td></tr>';
          table.append(stale);
        },
      });
      expect(result.launch?.started).toBe(hidden);
      if (hidden) {
        expect(result.preflight?.scanned).toBe(1);
        expect(result.report?.summary.skippedAlreadyRead).toBe(1);
      } else expect(result.requests).toEqual([]);
    },
  );

  it("removes badges when the primary data table has two visible bodies", async () => {
    const row = '<tr data-row-key="ExamineDoc#doc#task#NEW"><td>Task</td></tr>';
    const result = await runBadges({
      html:
        '<div class="vis-table" data-testid="task-table"><div class="vis-table-body">' +
        `<table><tbody>${row}</tbody><tbody>${row}</tbody></table></div></div>`,
    });
    expect(result.final.badges).toEqual([]);
  });

  it("does not label a row with conflicting React status aliases", async () => {
    const result = await runBadges({
      html: "<table><tbody><tr><td>Task</td></tr></tbody></table>",
      reactKeys: [
        {
          selector: "tr",
          kind: "props",
          property: "rowKey",
          key: "ExamineDoc#doc#task#NEW",
        },
        {
          selector: "tr",
          kind: "props",
          property: "recordKey",
          key: "ExamineDoc#doc#task#IN_PROGRESS",
        },
      ],
    });
    expect(result.final.badges).toEqual([]);
  });
});
