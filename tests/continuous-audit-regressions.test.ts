import { describe, expect, it } from "vitest";
import { respondAfterRequest, runEngine } from "./helpers/engine-harness";

const examineStatus =
  "GET /api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo";
const later = { taskType: "IntDocExamine", taskId: "later-task" };

describe("continuous audit: privacy and mutation prerequisites", () => {
  it("accepts numeric zero file IDs and consistent download aliases", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc", files: [{ id: 0, name: "zero.pdf" }] }],
      responses: {
        [examineStatus]: [
          { json: { downloaded: false, isDownloaded: false, isRead: false } },
        ],
      },
    });
    expect(result.downloads.map((file) => file.name)).toEqual(["zero.pdf"]);
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
  });

  it("retains fileId precedence when a record also has a separate attachment id", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          attachments: [
            { fileId: "file-1", id: "attachment-record-1", name: "notice.pdf" },
          ],
        },
      ],
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    expect(result.downloads).toHaveLength(1);
  });
  it.each([false, true])(
    "never downloads an ID marked confidential by any duplicate (private first: %s)",
    async (privateFirst) => {
      const publicCopy = { fileId: "file-1", name: "notice.pdf", main: true };
      const privateCopy = {
        fileId: "file-1",
        name: "private.pdf",
        isConfidential: true,
      };
      const result = await runEngine({
        tasks: [
          {
            taskType: "ExamineDoc",
            attachments: privateFirst
              ? [privateCopy, publicCopy]
              : [publicCopy, privateCopy],
          },
          later,
        ],
      });
      expect(result.downloads).toEqual([]);
      expect(
        result.requests.some((request) =>
          request.path.startsWith("/api/file-storage/"),
        ),
      ).toBe(false);
      expect(
        result.requests.filter((request) => request.method !== "GET"),
      ).toEqual([]);
      expect(result.report?.summary.outcome).toBe("error");
    },
  );

  it("rechecks the downloaded prerequisite in the final pre-mutation status", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }, later],
      preparePage: respondAfterRequest(
        "GET /api/karg/public/v1/examineDoc/task-1/actions",
        examineStatus,
        { json: { downloaded: false, isRead: false } },
      ),
    });
    expect(result.downloads).toHaveLength(1);
    expect(result.requests.some((request) => request.method === "POST")).toBe(
      false,
    );
    expect(
      result.requests.some((request) => request.path.includes("later-task")),
    ).toBe(false);
    expect(result.report?.results[0]?.status).toBe(
      "SERVER_DOWNLOAD_UNCONFIRMED",
    );
  });

  it.each([
    { downloaded: true, isDownloaded: false, isRead: false },
    { downloaded: true, isDownloaded: "false", isRead: false },
  ])(
    "rejects contradictory or malformed status aliases before downloading: %j",
    async (json) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc" }, later],
        responses: { [examineStatus]: [{ json }] },
      });
      expect(result.downloads).toEqual([]);
      expect(result.requests.some((request) => request.method !== "GET")).toBe(
        false,
      );
      expect(result.report?.results[0]?.status).toBe("TASK_ERROR");
    },
  );

  it.each([
    { fileId: ["file-1"], name: "notice.pdf" },
    { fileId: "file-1", name: 123 },
    { fileId: "file-1", main: "true" },
    { fileId: "file-1", attachmentType: ["MAIN_SIGN"] },
    { id: { value: "file-1" }, name: "notice.pdf" },
  ])(
    "rejects malformed or conflicting attachment identity metadata: %j",
    async (attachment) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc" }, later],
        responses: {
          "GET /api/karg/public/v1/incoming/documents/document-1/attachmentFiles":
            [{ json: { attachmentFiles: [attachment] } }],
        },
      });
      expect(result.downloads).toEqual([]);
      expect(
        result.requests.some((request) =>
          request.path.startsWith("/api/file-storage/"),
        ),
      ).toBe(false);
      expect(result.report?.results[0]?.status).toBe("TASK_ERROR");
    },
  );

  it("does not complete a different Admin task number introduced by refreshed metadata", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "AdminDocReview" }, later],
      responses: {
        "GET /api/task-management/public/v1/task/task-1": [
          { json: { task: { taskNumber: "number-task-1", status: "NEW" } } },
          {
            json: { task: { taskNumber: "other-task-number", status: "NEW" } },
          },
        ],
        "GET /api/order/public/v1/tasks/exec/review/other-task-number": [
          { json: { downloaded: true, isRead: false } },
          { json: { downloaded: true, isRead: false } },
        ],
        "GET /api/order/public/v1/tasks/adminDocReview/other-task-number/actions":
          [{ json: { reviewComplete: true } }],
        "PUT /api/order/public/v1/tasks/review/complete/other-task-number": [
          { status: 204 },
        ],
      },
    });
    expect(result.requests.some((request) => request.method !== "GET")).toBe(
      false,
    );
    expect(
      result.requests.some((request) =>
        request.path.includes("other-task-number"),
      ),
    ).toBe(false);
    expect(result.report?.results[0]?.status).toBe("TASK_ERROR");
  });

  it("does not complete AdminDocReview when downloaded is revoked before the mutation", async () => {
    const path = "GET /api/order/public/v1/tasks/exec/review/number-task-1";
    const result = await runEngine({
      tasks: [{ taskType: "AdminDocReview" }, later],
      preparePage: respondAfterRequest(
        "GET /api/order/public/v1/tasks/adminDocReview/number-task-1/actions",
        path,
        { json: { downloaded: false, isRead: false } },
      ),
    });
    expect(
      result.requests.some((request) =>
        request.path.includes("/review/complete/"),
      ),
    ).toBe(false);
    expect(
      result.requests.some((request) => request.path.includes("later-task")),
    ).toBe(false);
    expect(result.report?.summary.outcome).toBe("error");
  });
});
