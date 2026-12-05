import { describe, expect, it } from "vitest";
import type { TaskInfo } from "../src/features/task-processing/engine-types";
import { summaryText } from "../src/shared/run-presentation";
import { runBadges } from "./helpers/badge-harness";
import { runEngine } from "./helpers/engine-harness";

// S02409 disables IN_PROGRESS rows. S02124 renders one RcTable data region.
// These are modeled transitions, not additional captured server exchanges.
const contracts = [
  {
    type: "AdminDocReview",
    status: "/api/order/public/v1/tasks/exec/review/task-1",
    read: "PUT /api/order/public/v1/tasks/review/complete/task-1",
  },
  {
    type: "ExamineDoc",
    status: "/api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo",
    read: "POST /api/karg/public/v1/incoming/tasks/exec/task-1/markAsRead",
  },
  {
    type: "IntDocExamine",
    status: "/api/internal/public/v1/tasks/acquaintce/task-1",
    read: "POST /api/internal/public/v1/tasks/acquaintce/task-1/markAsRead",
  },
  {
    type: "OutDocExamine",
    status: "/api/outgoing/public/v1/tasks/acquaintance/task-1",
    read: "POST /api/outgoing/public/v1/tasks/acquaintance/task-1/markAsRead",
  },
];
const later = { taskType: "IntDocExamine", taskId: "later-task" };
const metadata = "/api/task-management/public/v1/task/task-1";

describe.each(contracts)("$type task availability", (contract) => {
  it("skips a visibly disabled IN_PROGRESS row without querying it", async () => {
    const result = await runEngine({
      tasks: [{ taskType: contract.type, taskNumber: "task-1" }, later],
      preparePage(window) {
        const row = window.document.querySelector("tr")!;
        row.setAttribute(
          "data-row-key",
          `${contract.type}#document-1#task-1#IN_PROGRESS`,
        );
      },
    });
    expect(result.report?.summary).toMatchObject({
      outcome: "success",
      skippedInProgress: 1,
      skippedAlreadyRead: 0,
      readMarkedTotal: 1,
    });
    expect(
      result.requests.some((request) => /task-1|document-1/.test(request.path)),
    ).toBe(false);
    expect(result.preflight?.results[0]).toMatchObject({ eligible: false });
    expect(result.preflight?.results[0]?.reason).toContain("IN_PROGRESS");
  });

  it("skips a task that the initial server response reports as IN_PROGRESS", async () => {
    const reply: TaskInfo = {
      downloaded: false,
      isRead: false,
      task: {
        taskNumber: "task-1",
        status: "IN_PROGRESS",
        type: contract.type,
      },
    };
    const result = await runEngine({
      tasks: [{ taskType: contract.type, taskNumber: "task-1" }, later],
      responses: {
        ["GET " +
          (contract.type === "AdminDocReview" ? metadata : contract.status)]: [
          { json: reply },
        ],
      },
    });
    expect(result.report?.summary).toMatchObject({
      outcome: "success",
      skippedInProgress: 1,
      readMarkedTotal: 1,
    });
    expect(
      result.requests.filter((request) =>
        /task-1|document-1/.test(request.path),
      ),
    ).toHaveLength(1);
    expect(result.downloads).toHaveLength(1);
  });

  it("stops when the task becomes IN_PROGRESS before its attachments are fetched", async () => {
    const first = {
      downloaded: false,
      isRead: false,
      task: { taskNumber: "task-1" },
    };
    const busy = {
      ...first,
      task: {
        taskNumber: "task-1",
        type: contract.type,
        status: "IN_PROGRESS",
      },
    };
    const result = await runEngine({
      tasks: [{ taskType: contract.type, taskNumber: "task-1" }, later],
      responses: {
        ["GET " + contract.status]: [{ json: first }, { json: busy }],
      },
    });
    expect(result.report?.summary.outcome).toBe("error");
    expect(result.report?.results[0]?.error).toContain("IN_PROGRESS");
    expect(result.downloads).toEqual([]);
    expect(result.requests.every((request) => request.method === "GET")).toBe(
      true,
    );
    expect(
      result.requests.some((request) =>
        /attachmentFiles|later-task/.test(request.path),
      ),
    ).toBe(false);
  });

  it("does not save or mutate a task that becomes IN_PROGRESS after its file response", async () => {
    const result = await runEngine({
      tasks: [{ taskType: contract.type, taskNumber: "task-1" }, later],
      preparePage(window) {
        const original = window.fetch;
        let fetchedFile = false;
        window.fetch = async (...args) => {
          const response = await original(...args);
          const path = new URL(String(args[0])).pathname;
          if (path === "/api/file-storage/public/v2/file") fetchedFile = true;
          if (fetchedFile && path === contract.status) {
            const info = (await response.json()) as TaskInfo;
            return new Response(
              JSON.stringify({
                ...info,
                task: { ...info.task, status: "IN_PROGRESS" },
              }),
              { headers: { "content-type": "application/json" } },
            );
          }
          return response;
        };
      },
    });
    expect(result.report?.summary.outcome).toBe("error");
    expect(result.report?.results[0]?.error).toContain("IN_PROGRESS");
    expect(result.downloads).toHaveLength(0);
    expect(result.requests.every((request) => request.method === "GET")).toBe(
      true,
    );
    expect(
      result.requests.some((request) => request.path.includes("later-task")),
    ).toBe(false);
  });

  it("can confirm an accepted read after an intermediate IN_PROGRESS reply", async () => {
    const result = await runEngine({
      tasks: [{ taskType: contract.type, taskNumber: "task-1" }],
      preparePage(window) {
        const original = window.fetch;
        let accepted = false;
        let delayed = false;
        window.fetch = async (...args) => {
          const response = await original(...args);
          const path = new URL(String(args[0])).pathname;
          if (`${args[1]?.method} ${path}` === contract.read) accepted = true;
          if (
            accepted &&
            path === metadata &&
            contract.type === "AdminDocReview"
          ) {
            return new Response(
              JSON.stringify({
                task: {
                  taskNumber: "task-1",
                  type: contract.type,
                  status: "IN_PROGRESS",
                },
              }),
              { headers: { "content-type": "application/json" } },
            );
          }
          if (accepted && !delayed && path === contract.status) {
            delayed = true;
            const info = (await response.json()) as TaskInfo;
            return new Response(
              JSON.stringify({
                ...info,
                isRead: false,
                task: { ...info.task, status: "IN_PROGRESS" },
              }),
              { headers: { "content-type": "application/json" } },
            );
          }
          return response;
        };
      },
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    expect(result.report?.results[0]?.readConfirmation).toMatchObject({
      accepted: true,
      confirmed: true,
      attempts: 2,
    });
    expect(
      result.requests.filter(
        (request) => `${request.method} ${request.path}` === contract.read,
      ),
    ).toHaveLength(1);
  });
});

describe("task availability presentation and limits", () => {
  it("refreshes ORDER metadata before fetching files when its review DTO has no task status", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "AdminDocReview", taskNumber: "task-1" }, later],
      responses: {
        ["GET " + metadata]: ["IN_WORK", "IN_PROGRESS"].map((status) => ({
          json: {
            task: { taskNumber: "task-1", type: "AdminDocReview", status },
          },
        })),
        ["GET " + contracts[0]!.status]: [
          { json: { downloaded: false, familiarized: false } },
        ],
      },
    });
    expect(result.report?.results[0]?.error).toContain("IN_PROGRESS");
    expect(result.downloads).toEqual([]);
    expect(
      result.requests.some((request) =>
        /attachmentFiles|later-task/.test(request.path),
      ),
    ).toBe(false);
  });

  it("does not rely on cached ORDER metadata after fetching a file", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "AdminDocReview", taskNumber: "task-1" }, later],
      preparePage(window) {
        const original = window.fetch;
        let downloaded = false;
        window.fetch = async (...args) => {
          const response = await original(...args);
          const path = new URL(String(args[0])).pathname;
          if (path === "/api/file-storage/public/v2/file") downloaded = true;
          if (downloaded && path === metadata)
            return new Response(
              JSON.stringify({
                task: {
                  taskNumber: "task-1",
                  type: "AdminDocReview",
                  status: "IN_PROGRESS",
                },
              }),
              { headers: { "content-type": "application/json" } },
            );
          return response;
        };
      },
    });
    expect(result.report?.results[0]?.error).toContain("IN_PROGRESS");
    expect(result.downloads).toHaveLength(0);
    expect(result.requests.every((request) => request.method === "GET")).toBe(
      true,
    );
    expect(
      result.requests.some((request) => request.path.includes("later-task")),
    ).toBe(false);
  });

  it("keeps disabled rows within the visible-row limit", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }, later],
      config: { taskTypes: ["ExamineDoc", "IntDocExamine"], maxTasks: 1 },
      preparePage(window) {
        window.document
          .querySelector("tr")!
          .setAttribute(
            "data-row-key",
            "ExamineDoc#document-1#task-1#IN_PROGRESS",
          );
      },
    });
    expect(result.report?.summary).toMatchObject({
      outcome: "success",
      skippedInProgress: 1,
    });
    expect(result.requests).toEqual([]);
  });

  it("shows why a run skipped busy tasks in both panels' shared summary", () => {
    expect(summaryText({ skippedInProgress: 2 })).toContain(
      "2 bildiriş serverdə emal",
    );
  });
});

function primaryTable(window: Window) {
  const table = window.document.querySelector("table")!;
  const root = window.document.createElement("div");
  root.className = "vis-table";
  root.dataset.testid = "task-table";
  table.replaceWith(root);
  root.innerHTML = '<div class="vis-table-body"></div>';
  root.firstElementChild!.append(table);
  return root;
}
const row =
  '<tr data-row-key="ExamineDoc#other-doc#other-task#NEW"><td>Widget</td></tr>';

describe("primary table data ownership", () => {
  it.each([
    "missing-region",
    "missing-table",
    "missing-tbody",
    "multiple-regions",
    "multiple-tables",
  ])("rejects an incomplete or ambiguous data layout (%s)", async (state) => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      preparePage(window) {
        const root = primaryTable(window);
        if (state === "missing-region")
          root.firstElementChild!.className = "vis-table-header";
        if (state === "missing-table")
          root.innerHTML = `<div class="vis-table-body"><div data-row-key="ExamineDoc#document-1#task-1#NEW">Task</div></div>`;
        if (state === "missing-tbody")
          root.querySelector("table")!.innerHTML = `<thead>${row}</thead>`;
        if (state === "multiple-regions")
          root.insertAdjacentHTML(
            "beforeend",
            `<div class="vis-table-content"><table>${row}</table></div>`,
          );
        if (state === "multiple-tables")
          root.firstElementChild!.insertAdjacentHTML(
            "beforeend",
            `<table>${row}</table>`,
          );
      },
    });
    expect(result.launch?.started).toBe(false);
    expect(result.state?.error).toContain("məlumat hissəsi");
    expect(result.requests).toEqual([]);
  });

  it("selects the visible data region when an old region is hidden", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      preparePage(window) {
        primaryTable(window).insertAdjacentHTML(
          "afterbegin",
          `<div hidden class="vis-table-body"><table>${row}</table></div>`,
        );
      },
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    expect(
      result.requests.some((request) => /other-task/.test(request.path)),
    ).toBe(false);
  });

  it.each(["thead", "tfoot"])(
    "ignores %s widgets inside the data table",
    async (section) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc" }],
        config: { taskTypes: ["ExamineDoc"], maxTasks: 1 },
        preparePage(window) {
          primaryTable(window)
            .querySelector("table")!
            .insertAdjacentHTML(
              "afterbegin",
              `<${section}>${row}</${section}>`,
            );
        },
      });
      expect(result.report?.results[0]?.status).toBe("READ_MARKED");
      expect(
        result.requests.some((request) => /other-task/.test(request.path)),
      ).toBe(false);
    },
  );

  it.each([
    "missing-region",
    "multiple-regions",
    "multiple-tables",
    "missing-tbody",
  ])(
    "does not label widgets in an invalid primary layout (%s)",
    async (state) => {
      const data = `<table>${state === "missing-tbody" ? `<thead>${row}</thead>` : row}</table>`;
      const html =
        '<div class="vis-table" data-testid="task-table">' +
        `<div class="${state === "missing-region" ? "vis-table-header" : "vis-table-body"}">${data}${state === "multiple-tables" ? data : ""}</div>` +
        (state === "multiple-regions"
          ? `<div class="vis-table-content">${data}</div>`
          : "") +
        "</div>";
      expect((await runBadges({ html })).final.badges).toEqual([]);
    },
  );

  it("labels only tbody rows in the visible data region", async () => {
    const result = await runBadges({
      html:
        '<div class="vis-table" data-testid="task-table">' +
        `<div hidden class="vis-table-body"><table>${row}</table></div>` +
        `<div class="vis-table-body"><table><thead>${row}</thead><tfoot>${row}</tfoot>` +
        '<tbody><tr data-row-key="IntDocExamine#doc#task#NEW"><td>Task</td></tr></tbody></table></div></div>',
    });
    expect(result.final.badges.map((badge) => badge.taskType)).toEqual([
      "IntDocExamine",
    ]);
  });
});

describe("task metadata value types", () => {
  it.each([
    { status: true },
    { type: 1 },
    { isNew: "false" },
    { isErroneous: "false" },
    { lastAction: [] },
    { lastAction: { code: ["READ"] } },
    { lastAction: { actionTs: {} } },
  ])("rejects malformed Task Management metadata %j", async (fields) => {
    const result = await runEngine({
      tasks: [{ taskType: "AdminDocReview" }, later],
      responses: {
        ["GET " + metadata]: [
          { json: { task: { taskNumber: "task-1", ...fields } } },
        ],
      },
    });
    expect(result.report?.summary.outcome).toBe("error");
    expect(result.requests).toHaveLength(1);
    expect(result.downloads).toEqual([]);
  });
});
