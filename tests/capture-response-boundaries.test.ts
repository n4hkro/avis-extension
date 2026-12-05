import { describe, expect, it } from "vitest";
import {
  type EngineExecution,
  fixtureResponse,
  respondAfterRequest,
  runEngine,
} from "./helpers/engine-harness";

const later = { taskType: "IntDocExamine", taskId: "later-task" };
const contracts = [
  {
    type: "AdminDocReview",
    attachments: "/api/order/public/v1/primary/document-1/attachmentFiles",
    actions: "/api/order/public/v1/tasks/adminDocReview/task-1/actions",
    actionKey: "reviewComplete",
    read: "PUT /api/order/public/v1/tasks/review/complete/task-1",
    status: "/api/order/public/v1/tasks/exec/review/task-1",
  },
  {
    type: "ExamineDoc",
    attachments:
      "/api/karg/public/v1/incoming/documents/document-1/attachmentFiles",
    actions: "/api/karg/public/v1/examineDoc/task-1/actions",
    actionKey: "examine",
    read: "POST /api/karg/public/v1/incoming/tasks/exec/task-1/markAsRead",
    status: "/api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo",
  },
  {
    type: "IntDocExamine",
    attachments: "/api/internal/public/v1/documents/document-1/attachmentFiles",
    actions: "/api/internal/public/v1/tasks/intDocExamine/task-1/actions",
    actionKey: "read",
    read: "POST /api/internal/public/v1/tasks/acquaintce/task-1/markAsRead",
    status: "/api/internal/public/v1/tasks/acquaintce/task-1",
  },
  {
    type: "OutDocExamine",
    attachments: "/api/outgoing/public/v1/documents/document-1/attachmentFiles",
    actions: "/api/outgoing/public/v1/outDocExamine/task-1/actions",
    actionKey: "examine",
    read: "POST /api/outgoing/public/v1/tasks/acquaintance/task-1/markAsRead",
    status: "/api/outgoing/public/v1/tasks/acquaintance/task-1",
  },
];

function expectHalted(result: EngineExecution) {
  expect(result.report?.summary.outcome).toBe("error");
  expect(result.report?.summary.readMarkedTotal).toBe(0);
  expect(
    result.requests.some((request) => request.path.includes("later-task")),
  ).toBe(false);
}

describe.each(contracts)("$type response boundaries", (contract) => {
  const attachment = {
    fileId: "file-1",
    name: "notice.pdf",
    attachmentType: "MAIN_SIGN",
    main: true,
  };
  const task = {
    taskType: contract.type,
    taskNumber: "task-1",
    initialDownloaded: true,
    attachments: [attachment],
  };

  it("does not download an attachment list identifying a different document", async () => {
    const result = await runEngine({
      tasks: [task, later],
      responses: {
        ["GET " + contract.attachments]: [
          {
            json: {
              document: { documentNumber: "another-document" },
              attachmentFiles: [attachment],
            },
          },
        ],
      },
    });
    expectHalted(result);
    expect(result.downloads).toEqual([]);
    expect(
      result.requests.some((request) =>
        request.path.startsWith("/api/file-storage/"),
      ),
    ).toBe(false);
    expect(result.requests.every((request) => request.method === "GET")).toBe(
      true,
    );
  });

  it("checks manifest identity again before saving fetched bytes", async () => {
    const result = await runEngine({
      tasks: [task, later],
      responses: {
        ["GET " + contract.attachments]: [
          { json: { attachmentFiles: [attachment] } },
          {
            json: {
              taskNumber: "another-task",
              attachmentFiles: [attachment],
            },
          },
        ],
      },
    });
    expectHalted(result);
    expect(result.downloads).toEqual([]);
    expect(result.requests.every((request) => request.method === "GET")).toBe(
      true,
    );
  });

  it("does not use a read permission identifying another task", async () => {
    const result = await runEngine({
      tasks: [task, later],
      responses: {
        ["GET " + contract.actions]: [
          {
            json: {
              [contract.actionKey]: true,
              task: { taskNumber: "another-task" },
            },
          },
        ],
      },
    });
    expectHalted(result);
    expect(result.downloads).toHaveLength(1);
    expect(result.requests.every((request) => request.method === "GET")).toBe(
      true,
    );
  });

  it("does not confirm a mutation reply identifying another document", async () => {
    const result = await runEngine({
      tasks: [task, later],
      responses: {
        [contract.read]: [{ json: { registerNumber: "another-document" } }],
      },
    });
    expectHalted(result);
    expect(result.report?.results[0]?.readConfirmation).toBeNull();
    const mutationIndex = result.requests.findIndex(
      (request) => request.method + " " + request.path === contract.read,
    );
    expect(mutationIndex).toBeGreaterThan(-1);
    expect(result.requests.slice(mutationIndex)).toHaveLength(1);
  });

  it.each([
    { name: "false", json: false },
    { name: "null", json: null },
    { name: "string", json: "accepted" },
    { name: "array of business errors", json: [{ error: "denied" }] },
  ])(
    "rejects a non-object HTTP 200 mutation reply ($name) without retrying",
    async ({ json }) => {
      const result = await runEngine({
        tasks: [task, later],
        responses: { [contract.read]: [{ json }] },
      });
      expectHalted(result);
      expect(result.report?.results[0]?.readConfirmation).toBeNull();
      expect(
        result.requests.filter(
          (request) => request.method + " " + request.path === contract.read,
        ),
      ).toHaveLength(1);
    },
  );

  it("accepts matching identities and an object acknowledgement without errors", async () => {
    const identity = {
      taskNumber: "task-1",
      task: { taskNumber: "task-1", type: contract.type },
      document: { documentNumber: "document-1" },
    };
    const result = await runEngine({
      tasks: [task],
      responses: {
        ["GET " + contract.attachments]: [
          { json: { ...identity, attachmentFiles: [attachment] } },
        ],
        ["GET " + contract.actions]: [
          { json: { ...identity, [contract.actionKey]: true } },
        ],
        [contract.read]: [
          { json: { ...identity, error: false, errors: [], accepted: true } },
        ],
      },
      preparePage: respondAfterRequest(
        contract.read,
        "GET " + contract.status,
        { json: { ...identity, downloaded: true, isRead: true } },
      ),
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    expect(result.report?.summary.outcome).toBe("success");
    expect(result.downloads).toHaveLength(1);
  });
});

it("rejects the wrong ORDER downloaded acknowledgement before sending complete", async () => {
  const downloaded = "/api/order/public/v1/tasks/review/downloaded/task-1";
  const result = await runEngine({
    tasks: [{ taskType: "AdminDocReview", taskNumber: "task-1" }, later],
    responses: {
      ["PUT " + downloaded]: [{ json: { taskNumber: "another-task" } }],
    },
  });
  expectHalted(result);
  expect(
    result.requests
      .filter((request) => request.method !== "GET")
      .map((request) => request.path),
  ).toEqual([downloaded]);
});

it("validates ORDER acknowledgements against its resolved taskNumber", async () => {
  const identity = {
    taskNumber: "resolved-number",
    registerNumber: "document-1",
  };
  const result = await runEngine({
    tasks: [{ taskType: "AdminDocReview", taskNumber: "resolved-number" }],
    responses: {
      "PUT /api/order/public/v1/tasks/review/downloaded/resolved-number": [
        { json: identity },
      ],
      "GET /api/order/public/v1/tasks/adminDocReview/resolved-number/actions": [
        { json: { ...identity, reviewComplete: true } },
      ],
      "PUT /api/order/public/v1/tasks/review/complete/resolved-number": [
        { json: identity },
      ],
    },
    preparePage(window) {
      const original = window.fetch;
      let downloaded = false;
      let familiarized = false;
      window.fetch = async (...args) => {
        const path = new URL(String(args[0])).pathname;
        const response = await original(...args);
        if (
          path ===
          "/api/order/public/v1/tasks/review/downloaded/resolved-number"
        )
          downloaded = true;
        if (
          path === "/api/order/public/v1/tasks/review/complete/resolved-number"
        )
          familiarized = true;
        return path === "/api/order/public/v1/tasks/exec/review/resolved-number"
          ? fixtureResponse({ json: { ...identity, downloaded, familiarized } })
          : response;
      };
    },
  });
  expect(result.report?.summary.outcome).toBe("success");
  expect(result.report?.results[0]).toMatchObject({
    status: "READ_MARKED",
    taskId: "task-1",
    taskNumber: "resolved-number",
    downloadConfirmation: { mutationSent: true, confirmed: true },
    readConfirmation: { accepted: true, confirmed: true },
  });
});

describe.each(contracts.slice(1))(
  "$type concurrent read confirmation",
  (contract) => {
    it.each([false, true])(
      "skips a task read during download polling (downloaded=%s) and continues the queue",
      async (downloaded) => {
        const result = await runEngine({
          tasks: [{ taskType: contract.type }, later],
          preparePage(window) {
            const originalFetch = window.fetch;
            const originalPost = window.postMessage;
            let saved = false;
            window.postMessage = (message) => {
              if (message.request?.type === "download/wait") saved = true;
              originalPost(message, "*");
            };
            window.fetch = async (...args) => {
              const path = new URL(String(args[0])).pathname;
              const response = await originalFetch(...args);
              return saved && path === contract.status
                ? fixtureResponse({ json: { downloaded, isRead: true } })
                : response;
            };
          },
        });
        expect(result.report?.results[0]).toMatchObject({
          status: "ALREADY_READ",
          after: { isRead: true, downloaded },
          readConfirmation: null,
        });
        expect(result.report?.results[0]?.files[0]?.status).toBe(
          "DOWNLOAD_COMPLETED",
        );
        expect(
          result.requests.some((request) => request.path === contract.actions),
        ).toBe(false);
        expect(
          result.requests.some(
            (request) => request.method + " " + request.path === contract.read,
          ),
        ).toBe(false);
        expect(result.report?.results[1]?.taskId).toBe("later-task");
        expect(result.report?.summary).toMatchObject({
          outcome: "success",
          skippedAlreadyRead: 1,
          readMarkedTotal: 1,
        });
      },
    );
  },
);
