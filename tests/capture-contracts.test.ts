import { describe, expect, it } from "vitest";
import { signedBdocFixture, zipFixture } from "./helpers/archive";
import { runEngine } from "./helpers/engine-harness";

// Sanitized contracts from AVIS capture f2aada23. No captured credentials,
// employee identifiers or document contents are embedded here.
const modules = [
  {
    taskType: "ExamineDoc",
    status: "/api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo",
    actions: "/api/karg/public/v1/examineDoc/task-1/actions",
    key: "examine",
    downloadedKey: "downloaded",
  },
  {
    taskType: "IntDocExamine",
    status: "/api/internal/public/v1/tasks/acquaintce/task-1",
    actions: "/api/internal/public/v1/tasks/intDocExamine/task-1/actions",
    key: "read",
    downloadedKey: "downloaded",
  },
  {
    taskType: "OutDocExamine",
    status: "/api/outgoing/public/v1/tasks/acquaintance/task-1",
    actions: "/api/outgoing/public/v1/outDocExamine/task-1/actions",
    key: "examine",
    downloadedKey: "isDownloaded",
  },
];
const readPath = (module: (typeof modules)[number]) =>
  module.status.replace(/\/readTaskInfo$/, "") + "/markAsRead";
const later = { taskType: "ExamineDoc", taskId: "later-task" };

describe.each(modules)("captured $taskType contract", (module) => {
  it("downloads every attachment before the exact read action and confirms isRead", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: module.taskType,
          files: [
            { id: "primary", name: "main.pdf" },
            { id: "extra", name: "extra.pdf" },
          ],
        },
      ],
    });
    expect(result.downloads.map((file) => file.name)).toEqual([
      "main.pdf",
      "extra.pdf",
    ]);
    const mutations = result.requests.filter(
      (request) => request.method !== "GET",
    );
    expect(mutations).toEqual([
      expect.objectContaining({
        method: "POST",
        path: readPath(module),
        body: '{"comment":""}',
      }),
    ]);
    const paths = result.requests.map((request) => request.path);
    const actionIndex = paths.indexOf(module.actions);
    expect(actionIndex).toBeGreaterThan(
      paths.indexOf("/api/file-storage/public/v2/file?fileId=extra"),
    );
    expect(paths[actionIndex + 1]).toBe(module.status);
    expect(paths[actionIndex + 2]).toMatch(/\/attachmentFiles$/);
    expect(paths[actionIndex + 3]).toBe(readPath(module));
    expect(paths[actionIndex + 4]).toBe(module.status);
    expect(result.report?.results[0]).toMatchObject({
      status: "READ_MARKED",
      downloadConfirmation: { confirmed: true, downloaded: true },
      readConfirmation: { confirmed: true, isRead: true },
    });
  });

  it.each([false, "true", null, undefined])(
    "requires the current action flag to be boolean true: %s",
    async (flag) => {
      const result = await runEngine({
        tasks: [{ taskType: module.taskType }, later],
        responses: {
          ["GET " + module.actions]: [{ json: { [module.key]: flag } }],
        },
      });
      expect(result.downloads).toHaveLength(1);
      expect(result.report?.results[0]?.error).toContain(module.key + "=true");
      expect(result.requests.some((request) => request.method === "POST")).toBe(
        false,
      );
      expect(
        result.requests.some((request) => request.path.includes("later-task")),
      ).toBe(false);
    },
  );

  it("stops before the read mutation if the native browser download fails", async () => {
    const result = await runEngine({
      tasks: [{ taskType: module.taskType }, later],
      cancelDownload: true,
    });
    expect(result.report?.results[0]?.status).toBe("DOWNLOAD_INCOMPLETE");
    expect(
      result.requests.some((request) => request.path === readPath(module)),
    ).toBe(false);
    expect(
      result.requests.some((request) => request.path === module.actions),
    ).toBe(false);
  });

  it("rechecks downloaded after loading the action instead of using an older true value", async () => {
    const result = await runEngine({
      tasks: [{ taskType: module.taskType }, later],
      responses: {
        ["GET " + module.status]: [false, false, true, true, false].map(
          (downloaded) => ({
            json: { [module.downloadedKey]: downloaded, isRead: false },
          }),
        ),
      },
    });
    expect(result.report?.results[0]?.status).toBe(
      "SERVER_DOWNLOAD_UNCONFIRMED",
    );
    expect(result.requests.some((request) => request.method === "POST")).toBe(
      false,
    );
    expect(
      result.requests.some((request) => request.path.includes("later-task")),
    ).toBe(false);
  });

  it("requires post-mutation read confirmation and keeps the accepted mutation in the report", async () => {
    const result = await runEngine({
      tasks: [{ taskType: module.taskType, neverConfirmRead: true }, later],
    });
    expect(result.report?.results[0]).toMatchObject({
      status: "SERVER_READ_UNCONFIRMED",
      readConfirmation: { accepted: true, confirmed: false, isRead: false },
    });
    expect(
      result.requests.filter((request) => request.path === readPath(module)),
    ).toHaveLength(1);
    expect(
      result.requests.some((request) => request.path.includes("later-task")),
    ).toBe(false);
  });

  it("honors stop while the current action request is in flight", async () => {
    const result = await runEngine({
      tasks: [{ taskType: module.taskType }, later],
      stopAtRequest: "GET " + module.actions,
    });
    expect(result.report?.summary.outcome).toBe("stopped");
    expect(result.requests.some((request) => request.method === "POST")).toBe(
      false,
    );
  });

  it("does not retry a failed read mutation", async () => {
    const result = await runEngine({
      tasks: [{ taskType: module.taskType }, later],
      responses: { ["POST " + readPath(module)]: [{ status: 503 }] },
    });
    expect(result.report?.summary.outcome).toBe("error");
    expect(
      result.requests.filter((request) => request.path === readPath(module)),
    ).toHaveLength(1);
    expect(
      result.requests.some((request) => request.path.includes("later-task")),
    ).toBe(false);
  });

  it.each([
    { task: { taskNumber: "another-task" } },
    { task: { type: "AdminDocReview" } },
    { document: { documentNumber: "another-document" } },
    { document: { registerNumber: "another-document" } },
  ])(
    "rejects a status response bound to another task or document: %j",
    async (identity) => {
      const result = await runEngine({
        tasks: [{ taskType: module.taskType }, later],
        responses: {
          ["GET " + module.status]: [
            {
              json: {
                [module.downloadedKey]: true,
                isRead: false,
                ...identity,
              },
            },
          ],
        },
      });
      expect(result.downloads).toEqual([]);
      expect(result.report?.results[0]?.error).toContain("uyğun gəlmir");
      expect(result.requests.some((request) => request.method === "POST")).toBe(
        false,
      );
    },
  );
});

describe("capture-driven format handling", () => {
  it.each(["AdminDocReview", "ExamineDoc", "IntDocExamine", "OutDocExamine"])(
    "does not substitute an attachment record id for a missing storage fileId in %s",
    async (taskType) => {
      const result = await runEngine({
        tasks: [
          {
            taskType,
            attachments: [{ id: "attachment-record", name: "missing.pdf" }],
          },
        ],
      });
      expect(result.report?.results[0]?.files[0]?.status).toBe(
        "MISSING_FILE_ID",
      );
      expect(
        result.requests.some((request) =>
          request.path.startsWith("/api/file-storage/"),
        ),
      ).toBe(false);
      expect(result.requests.some((request) => request.method !== "GET")).toBe(
        false,
      );
    },
  );

  it("accepts a fully verified BDOC with a PDF source name and saves it as ADOC", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "OutDocExamine",
          files: [
            {
              id: "file-1",
              name: "Qoşma sənəd.pdf",
              body: await signedBdocFixture(),
            },
          ],
        },
      ],
    });
    expect(result.downloads.map((file) => file.name)).toEqual([
      "Qoşma sənəd.adoc",
    ]);
    expect(result.report?.results[0]?.files[0]).toMatchObject({
      fileName: "Qoşma sənəd.adoc",
      originalFileName: "Qoşma sənəd.pdf",
      verification: {
        type: "BDOC",
        valid: true,
        cryptoSignatureVerified: true,
      },
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
  });

  it("rejects an invalid BDOC signature even when the source name ends in PDF", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "OutDocExamine",
          files: [
            {
              id: "file-1",
              name: "attachment.pdf",
              body: await signedBdocFixture({ corruptSignature: true }),
            },
          ],
        },
      ],
    });
    expect(result.downloads).toEqual([]);
    expect(result.report?.results[0]?.status).toBe("DOWNLOAD_INCOMPLETE");
    expect(result.requests.some((request) => request.method === "POST")).toBe(
      false,
    );
  });

  it("continues to reject an ordinary ZIP disguised as a PDF", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [
            {
              id: "file-1",
              name: "fake.pdf",
              body: zipFixture([{ name: "payload", body: "data" }]),
            },
          ],
        },
      ],
    });
    expect(result.downloads).toEqual([]);
    expect(result.report?.results[0]?.status).toBe("DOWNLOAD_INCOMPLETE");
  });
});

describe("captured order review DTO", () => {
  const status = "GET /api/order/public/v1/tasks/exec/review/number-task-1";
  const actions =
    "GET /api/order/public/v1/tasks/adminDocReview/number-task-1/actions";

  it("skips a familiarized review without needing an available action", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "AdminDocReview" }],
      responses: {
        [status]: [
          {
            json: {
              registerNumber: "document-1",
              downloaded: true,
              familiarized: true,
            },
          },
        ],
        [actions]: [{ status: 403 }],
      },
    });
    expect(result.downloads).toEqual([]);
    expect(result.report?.summary.outcome).toBe("success");
    expect(result.report?.summary.skippedAlreadyRead).toBe(1);
    expect(
      result.requests.some((request) => "GET " + request.path === actions),
    ).toBe(false);
  });

  it("confirms familiarized=true when task-management metadata still lags", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "AdminDocReview", neverConfirmRead: true }],
      responses: {
        [status]: [false, false, true, true, true, true].map(
          (downloaded, index) => ({
            json: {
              registerNumber: "document-1",
              downloaded,
              familiarized: index === 5,
            },
          }),
        ),
      },
    });
    expect(result.report?.results[0]).toMatchObject({
      status: "READ_MARKED",
      readConfirmation: { confirmed: true },
      after: { isRead: true },
    });
    expect(
      result.requests.filter((request) => "GET " + request.path === actions),
    ).toHaveLength(1);
  });
});

describe("portal request ID compatibility", () => {
  it.each(["missing", "missing-module", "missing-generator"] as const)(
    "works when the old Webpack dependency is %s and generates fresh numeric IDs",
    async (webpack) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc" }],
        webpack,
      });
      expect(result.report?.summary.outcome).toBe("success");
      const ids = result.requests.map(
        (request) => request.headers["x-request-id"]!,
      );
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.every((id) => /^\d{1,23}$/.test(id))).toBe(true);
      for (let index = 1; index < ids.length; index++)
        expect(BigInt(ids[index]!) - BigInt(ids[index - 1]!)).toBe(1n);
    },
  );
});
