import { describe, expect, it } from "vitest";
import type { Attachment } from "../src/features/task-processing/engine-types";
import { runBadges } from "./helpers/badge-harness";
import {
  type EngineExecution,
  type FixtureResponse,
  runEngine,
} from "./helpers/engine-harness";

// Synthetic cases based on S02409/S02124/S02066 (table lifecycle),
// S02268/S02272 (request headers), and the four captured document DTOs.
// No captured credentials, device values, employee IDs or documents are used.
const contracts = [
  {
    type: "AdminDocReview",
    category: "ORDER",
    manifest: "/api/order/public/v1/primary/document-1/attachmentFiles",
    status: "/api/order/public/v1/tasks/exec/review/task-1",
  },
  {
    type: "ExamineDoc",
    category: "INCOMING",
    manifest:
      "/api/karg/public/v1/incoming/documents/document-1/attachmentFiles",
    status: "/api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo",
  },
  {
    type: "IntDocExamine",
    category: "INTERNAL",
    manifest: "/api/internal/public/v1/documents/document-1/attachmentFiles",
    status: "/api/internal/public/v1/tasks/acquaintce/task-1",
  },
  {
    type: "OutDocExamine",
    category: "OUTGOING",
    manifest: "/api/outgoing/public/v1/documents/document-1/attachmentFiles",
    status: "/api/outgoing/public/v1/tasks/acquaintance/task-1",
  },
];
const filePath = "/api/file-storage/public/v2/file?fileId=file-1";
const attachment: Attachment = {
  fileId: "file-1",
  name: "notice.pdf",
  attachmentType: "MAIN_SIGN",
  main: true,
  fileHash: "fixture-version-1",
};
const later = { taskType: "IntDocExamine", taskId: "later-task" };

function manifest(type: string, files: Attachment[]): FixtureResponse {
  return {
    json: type === "AdminDocReview" ? files : { attachmentFiles: files },
  };
}

function expectNoRead(result: EngineExecution) {
  expect(result.report?.summary.outcome).toBe("error");
  expect(result.report?.summary.readMarkedTotal).toBe(0);
  expect(result.requests.every((request) => request.method === "GET")).toBe(
    true,
  );
  expect(
    result.requests.some((request) => request.path.includes("later-task")),
  ).toBe(false);
}

function wrapTaskTable(window: Window, bodyClass = "vis-table-body") {
  const table = window.document.querySelector("table")!;
  const root = window.document.createElement("div");
  root.className = "vis-table";
  root.setAttribute("data-testid", "task-table");
  table.replaceWith(root);
  const body = window.document.createElement("div");
  body.className = bodyClass;
  root.append(body);
  body.append(table);
  return root;
}

describe("captured task table lifecycle", () => {
  it.each(["vis-spin-blur", "aria-busy", "spinner sibling"])(
    "does not start from stale rows while the table is loading (%s)",
    async (kind) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc" }],
        preparePage(window) {
          const root = wrapTaskTable(window);
          if (kind === "aria-busy") {
            root.setAttribute("aria-busy", "true");
          } else {
            const spin = window.document.createElement("div");
            spin.className = "vis-spin-nested-loading";
            root.replaceWith(spin);
            const container = window.document.createElement("div");
            container.className =
              "vis-spin-container" +
              (kind === "vis-spin-blur" ? " vis-spin-blur" : "");
            spin.append(container);
            container.append(root);
            if (kind === "spinner sibling") {
              spin.insertAdjacentHTML(
                "afterbegin",
                '<div><div class="vis-spin vis-spin-spinning"></div></div>',
              );
            }
          }
        },
      });
      expect(result.launch?.started).toBe(false);
      expect(result.state?.error).toContain("yüklənir");
      expect(result.requests).toEqual([]);
      expect(result.downloads).toEqual([]);
      expect(result.running).toBe(false);
    },
  );

  it("ignores an unrelated loading widget outside the task table", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      preparePage(window) {
        wrapTaskTable(window);
        window.document.body.insertAdjacentHTML(
          "afterbegin",
          '<aside aria-busy="true"><div class="vis-spin-spinning"></div></aside>',
        );
      },
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
  });

  it("uses the visible task table when an inactive view kept a hidden table", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      preparePage(window) {
        wrapTaskTable(window);
        window.document.body.insertAdjacentHTML(
          "afterbegin",
          '<div hidden data-testid="task-table"><table><tr data-row-key="ExamineDoc#old-doc#old-task#NEW"><td>Inactive task</td></tr></table></div>',
        );
      },
    });
    expect(result.report?.summary.outcome).toBe("success");
    expect(result.report?.results.map((task) => task.taskId)).toEqual([
      "task-1",
    ]);
    expect(
      result.requests.some((request) => /old-task/.test(request.path)),
    ).toBe(false);
  });

  it("rejects multiple visible primary tables instead of choosing a queue arbitrarily", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      preparePage(window) {
        wrapTaskTable(window);
        window.document.body.insertAdjacentHTML(
          "beforeend",
          '<table data-testid="task-table"><tr data-row-key="ExamineDoc#other-doc#other-task#NEW"><td>Other task</td></tr></table>',
        );
      },
    });
    expect(result.launch?.started).toBe(false);
    expect(result.requests).toEqual([]);
  });

  it.each(["vis-table-body", "vis-table-content"])(
    "only processes the captured data region (%s)",
    async (bodyClass) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc" }],
        config: { taskTypes: ["ExamineDoc"], maxTasks: 1, intervalMs: 100 },
        preparePage(window) {
          wrapTaskTable(window, bodyClass).insertAdjacentHTML(
            "afterbegin",
            '<div class="vis-table-header"><table><tr data-row-key="ExamineDoc#other-doc#other-task#NEW"><td>Header widget</td></tr></table></div>',
          );
        },
      });
      expect(result.report?.summary.outcome).toBe("success");
      expect(result.report?.results.map((task) => task.taskId)).toEqual([
        "task-1",
      ]);
      expect(
        result.requests.some((request) => /other-task/.test(request.path)),
      ).toBe(false);
    },
  );

  it("reports a loaded, explicitly empty portal table as a successful no-op", async () => {
    const result = await runEngine({
      tasks: [],
      preparePage(window) {
        const root = wrapTaskTable(window);
        root.classList.add("vis-table-empty");
        root.querySelector("tbody")!.innerHTML =
          '<tr class="vis-table-placeholder"><td><div class="vis-empty">No tasks</div></td></tr>';
      },
    });
    expect(result.launch?.started).toBe(true);
    expect(result.report?.summary).toMatchObject({
      outcome: "success",
      processedTasks: 0,
      taskErrors: 0,
    });
    expect(result.requests).toEqual([]);
    expect(result.downloads).toEqual([]);
  });

  it("still rejects markup without a confirmed task list or empty state", async () => {
    const result = await runEngine({ tasks: [] });
    expect(result.launch?.started).toBe(false);
    expect(result.requests).toEqual([]);
  });

  it("keeps visual labels within the same visible data region", async () => {
    const result = await runBadges({
      html:
        '<div hidden data-testid="task-table"><table><tr data-row-key="OutDocExamine#old#old#NEW"><td>Hidden</td></tr></table></div>' +
        '<div class="vis-table" data-testid="task-table">' +
        '<div class="vis-table-header"><table><tr data-row-key="IntDocExamine#other#other#NEW"><td>Other</td></tr></table></div>' +
        '<div class="vis-table-body"><table><tr data-row-key="ExamineDoc#doc#task#NEW"><td>Primary</td></tr></table></div></div>',
    });
    expect(result.final.badges.map((badge) => badge.taskType)).toEqual([
      "ExamineDoc",
    ]);
    expect(result.final.networkRequests).toBe(0);
  });

  it("recognizes the portal's vis selection column even when it contains text", async () => {
    const result = await runBadges({
      html: '<table><tr data-row-key="ExamineDoc#doc#task#NEW"><td class="vis-table-selection-column"><input type="checkbox">Select</td><td class="content">Notice</td></tr></table>',
    });
    expect(result.final.badges[0]?.parent).toBe("content");
  });
});

describe.each(contracts)("$type captured request headers", (contract) => {
  it("sends the portal accepts header on metadata, file and read requests", async () => {
    const result = await runEngine({
      tasks: [{ taskType: contract.type, taskNumber: "task-1" }],
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    expect(result.requests.some((request) => request.method !== "GET")).toBe(
      true,
    );
    expect(
      result.requests.every(
        (request) => request.headers.accepts === "application/json",
      ),
    ).toBe(true);
    expect(
      result.requests.find((request) => request.path === filePath)?.headers,
    ).toMatchObject({ accept: "*/*", "x-task-id": "task-1" });
  });

  it("forwards source-defined optional encrypted device fields on every request", async () => {
    const result = await runEngine({
      tasks: [{ taskType: contract.type, taskNumber: "task-1" }],
      preparePage(window) {
        window.localStorage.setItem(
          "device-info",
          JSON.stringify({
            ip: "fixture-enc-ip",
            mac: "fixture-enc-mac",
            userName: "fixture-enc-user",
          }),
        );
      },
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    for (const request of result.requests)
      expect(request.headers).toMatchObject({
        "x-enc-client-ip": "fixture-enc-ip",
        "x-enc-client-mac": "fixture-enc-mac",
        "x-enc-client-username": "fixture-enc-user",
      });
  });
});

describe("source-defined optional device metadata", () => {
  it.each([
    { name: "invalid JSON", value: "not-json" },
    { name: "array", value: "[]" },
    { name: "non-string IP", value: '{"ip":42}' },
    { name: "line break in a header", value: '{"mac":"one\\r\\ntwo"}' },
  ])("fails before sending requests for $name", async ({ value }) => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      preparePage(window) {
        window.localStorage.setItem("device-info", value);
      },
    });
    expectNoRead(result);
    expect(result.requests).toEqual([]);
    expect(result.report?.results[0]?.error).toContain("device-info");
  });

  it("reads fresh optional device fields without persisting or logging them", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      preparePage(window) {
        window.localStorage.setItem("device-info", '{"ip":"first-device"}');
        const original = window.fetch;
        window.fetch = async (...args) => {
          const response = await original(...args);
          window.localStorage.setItem("device-info", '{"ip":"next-device"}');
          return response;
        };
      },
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    expect(result.requests[0]?.headers["x-enc-client-ip"]).toBe("first-device");
    expect(
      result.requests
        .slice(1)
        .every(
          (request) => request.headers["x-enc-client-ip"] === "next-device",
        ),
    ).toBe(true);
    expect(JSON.stringify([result.logs, result.report])).not.toContain(
      "first-device",
    );
    expect(JSON.stringify([result.logs, result.report])).not.toContain(
      "next-device",
    );
  });
});

describe.each(contracts)("$type File Storage retry boundary", (contract) => {
  it.each([
    { name: "private", files: [{ ...attachment, confidential: true }] },
    { name: "replaced", files: [{ ...attachment, fileHash: "new-version" }] },
    { name: "removed", files: [] },
  ])("does not retry a now $name attachment", async ({ files }) => {
    const result = await runEngine({
      tasks: [
        {
          taskType: contract.type,
          taskNumber: "task-1",
          initialDownloaded: true,
          attachments: [attachment],
        },
        later,
      ],
      responses: {
        ["GET " + contract.manifest]: [
          manifest(contract.type, [attachment]),
          manifest(contract.type, files),
        ],
        ["GET " + filePath]: [{ status: 503 }],
      },
    });
    expectNoRead(result);
    expect(result.report?.results[0]?.status).toBe("ATTACHMENTS_CHANGED");
    expect(
      result.requests.filter((request) => request.path === filePath),
    ).toHaveLength(1);
    expect(result.downloads).toEqual([]);
  });

  it("does not retry when current attachment metadata cannot be checked", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: contract.type,
          taskNumber: "task-1",
          attachments: [attachment],
        },
        later,
      ],
      responses: {
        ["GET " + contract.manifest]: [
          manifest(contract.type, [attachment]),
          { status: 403 },
        ],
        ["GET " + filePath]: [{ throwError: "fixture transport failure" }],
      },
    });
    expectNoRead(result);
    expect(
      result.requests.filter((request) => request.path === filePath),
    ).toHaveLength(1);
    expect(result.downloads).toEqual([]);
  });

  it("still retries a transient error after checking unchanged metadata", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: contract.type,
          taskNumber: "task-1",
          initialDownloaded: true,
          attachments: [attachment],
        },
      ],
      responses: { ["GET " + filePath]: [{ status: 503 }] },
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    const indices = result.requests.flatMap((request, index) =>
      request.path === filePath ? [index] : [],
    );
    expect(indices).toHaveLength(2);
    expect(
      result.requests
        .slice(indices[0]! + 1, indices[1])
        .some((request) => request.path === contract.manifest),
    ).toBe(true);
    expect(result.downloads).toHaveLength(1);
  });
});

describe.each(contracts)("$type document category identity", (contract) => {
  it.each(["OTHER_MODULE", { id: "INCOMING" }])(
    "rejects a supplied category inconsistent with the selected document (%j)",
    async (category) => {
      const result = await runEngine({
        tasks: [{ taskType: contract.type, taskNumber: "task-1" }, later],
        responses: {
          ["GET " + contract.status]: [
            {
              json: {
                downloaded: false,
                isRead: false,
                document: { documentNumber: "document-1", category },
              },
            },
          ],
        },
      });
      expectNoRead(result);
      expect(result.downloads).toEqual([]);
      expect(result.report?.results[0]?.error).toContain("category");
    },
  );

  it("accepts the source-defined category and matching document number", async () => {
    const result = await runEngine({
      tasks: [{ taskType: contract.type, taskNumber: "task-1" }],
      responses: {
        ["GET " + contract.status]: [
          {
            json: {
              downloaded: false,
              isRead: false,
              document: {
                documentNumber: "document-1",
                category: contract.category,
              },
            },
          },
        ],
      },
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
  });
});
