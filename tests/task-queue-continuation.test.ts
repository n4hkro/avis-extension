import { describe, expect, it } from "vitest";
import { summaryText } from "../src/shared/run-presentation";

// Integrity and contract suites isolate the affected task. This suite owns
// continuation across notifications and the shared session/Stop boundaries.
import {
  type EngineScenario,
  respondAfterRequest,
  runEngine,
  type TaskFixture,
  tokenFixture,
} from "./helpers/engine-harness";

const status = "/api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo";
const read = "/api/karg/public/v1/incoming/tasks/exec/task-1/markAsRead";
const attachments =
  "/api/karg/public/v1/incoming/documents/document-1/attachmentFiles";
const following: TaskFixture[] = [
  {
    taskType: "ExamineDoc",
    taskId: "later-task",
    files: [{ id: "later-file", name: "later.pdf" }],
  },
  {
    taskType: "IntDocExamine",
    taskId: "last-task",
    files: [{ id: "last-file", name: "last.pdf" }],
  },
];

interface TaskFailure {
  name: string;
  task?: Partial<TaskFixture>;
  responses?: EngineScenario["responses"];
  readAttempts?: number;
  preparePage?: EngineScenario["preparePage"];
}
const failures: TaskFailure[] = [
  {
    name: "manifest changed during download",
    preparePage: respondAfterRequest(
      "GET /api/file-storage/public/v2/file?fileId=file-1",
      "GET " + attachments,
      {
        json: {
          attachmentFiles: [
            { fileId: "replacement-file", name: "replacement.pdf", main: true },
          ],
        },
      },
    ),
  },
  {
    name: "task became busy during download",
    preparePage: respondAfterRequest(
      "GET /api/file-storage/public/v2/file?fileId=file-1",
      "GET " + status,
      {
        json: {
          downloaded: true,
          isRead: false,
          task: { status: "IN_PROGRESS" },
        },
      },
    ),
  },
  {
    name: "preflight HTTP failure",
    responses: { ["GET " + status]: [{ status: 500 }, { status: 500 }] },
  },
  {
    name: "preflight malformed metadata",
    responses: { ["GET " + status]: [{ json: { downloaded: "invalid" } }] },
  },
  {
    name: "attachment list failure",
    responses: { ["GET " + attachments]: [{ status: 404 }] },
  },
  { name: "empty attachments", task: { attachments: [] } },
  { name: "missing file id", task: { attachments: [{ name: "missing.pdf" }] } },
  {
    name: "confidential attachment",
    task: {
      attachments: [
        { fileId: "file-1", name: "private.pdf", confidential: true },
      ],
    },
  },
  {
    name: "file HTTP failure",
    task: { files: [{ id: "file-1", name: "missing.pdf", status: 404 }] },
  },
  {
    name: "task permission denied",
    task: { files: [{ id: "file-1", name: "denied.pdf", status: 403 }] },
  },
  {
    name: "file integrity failure",
    task: { files: [{ id: "file-1", name: "invalid.pdf", body: "not a PDF" }] },
  },
  {
    name: "server download not confirmed",
    task: { neverConfirmDownloaded: true },
  },
  { name: "read permission unavailable", task: { readActionAvailable: false } },
  {
    name: "read request rejected",
    responses: { ["POST " + read]: [{ status: 500 }] },
    readAttempts: 1,
  },
  {
    name: "accepted read not confirmed",
    task: { neverConfirmRead: true },
    readAttempts: 1,
  },
];

describe("each notification completes independently", () => {
  it.each(failures)(
    "continues after $name and preserves the failed result",
    async ({ task, responses, readAttempts = 0, preparePage }) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc", ...task }, ...following],
        responses,
        preparePage,
      });
      expect(result.report?.results).toHaveLength(3);
      expect(
        result.report?.results.slice(1).map((task) => task.status),
      ).toEqual(["READ_MARKED", "READ_MARKED"]);
      expect(result.report?.results[0]?.error).toBeTruthy();
      expect(result.report?.results[0]?.readConfirmation?.confirmed).not.toBe(
        true,
      );
      expect(result.report?.summary).toMatchObject({
        outcome: "error",
        completedWithErrors: true,
        taskErrors: 1,
        processedTasks: 3,
        readMarkedTotal: 2,
        haltedOnTask: null,
      });
      expect(
        result.requests.filter(
          (request) => request.method === "POST" && request.path === read,
        ),
      ).toHaveLength(readAttempts);
      expect(result.downloads.map((file) => file.name)).toEqual(
        expect.arrayContaining(["later.pdf", "last.pdf"]),
      );
      expect(result.state?.error).toContain(
        "2 bildiriş oxunmuş kimi təsdiqləndi",
      );
      expect(result.state?.error).toContain(result.report!.results[0]!.error!);
    },
  );

  it.each(["AdminDocReview", "ExamineDoc", "IntDocExamine", "OutDocExamine"])(
    "continues after an invalid file in %s",
    async (taskType) => {
      const result = await runEngine({
        tasks: [
          {
            taskType,
            files: [{ id: "bad-file", name: "bad.pdf", body: "invalid" }],
          },
          ...following,
        ],
      });
      expect(result.report?.summary.readMarkedTotal).toBe(2);
      expect(result.report?.results[0]?.counts.downloadTriggered).toBe(0);
      expect(
        result.requests
          .filter((request) => request.method !== "GET")
          .every((request) => /later-task|last-task/.test(request.path)),
      ).toBe(true);
    },
  );

  it("marks each successful task read before starting the next task", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }, ...following],
    });
    const marked = result.requests.findIndex(
      (request) => request.method === "POST" && request.path === read,
    );
    const next = result.requests.findIndex((request) =>
      request.path.includes("later-task"),
    );
    expect(marked).toBeGreaterThan(0);
    expect(next).toBeGreaterThan(marked);
    expect(result.report?.summary.readMarkedTotal).toBe(3);
    expect(result.report?.summary.outcome).toBe("success");
  });

  it("records all failed notifications while respecting the selected task limit", async () => {
    const result = await runEngine({
      tasks: [
        { taskType: "ExamineDoc", attachments: [] },
        { taskType: "ExamineDoc", attachments: [] },
        ...following,
      ],
      config: {
        taskTypes: ["ExamineDoc", "IntDocExamine"],
        maxTasks: 2,
        intervalMs: 100,
      },
    });
    expect(result.report?.summary).toMatchObject({
      taskErrors: 2,
      processedTasks: 2,
      readMarkedTotal: 0,
      completedWithErrors: true,
      haltedOnTask: null,
    });
    expect(
      result.requests.some((request) =>
        /later-task|last-task/.test(request.path),
      ),
    ).toBe(false);
  });

  it("distinguishes completed-with-errors from a halted run in the panel", () => {
    expect(
      summaryText({
        outcome: "error",
        completedWithErrors: true,
        taskErrors: 1,
        processedTasks: 3,
      }),
    ).toContain("Emal xətalarla tamamlandı");
    expect(summaryText({ outcome: "error", haltedOnTask: {} })).toContain(
      "Emal xəta ilə dayandı",
    );
  });
});

describe("global interruption still stops the queue", () => {
  it.each([
    "GET " + status,
    "GET /api/file-storage/public/v2/file?fileId=file-1",
    "POST " + read,
  ])("stops on session rejection at %s", async (endpoint) => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }, ...following],
      responses: { [endpoint]: [{ status: 401 }] },
    });
    expect(result.report?.summary.haltedOnTask).not.toBeNull();
    expect(result.report?.summary.completedWithErrors).toBe(false);
    expect(
      result.requests.some((request) =>
        /later-task|last-task/.test(request.path),
      ),
    ).toBe(false);
    expect(
      result.requests.filter(
        (request) => request.method + " " + request.path === endpoint,
      ),
    ).toHaveLength(1);
    expect(result.state?.error).toContain("HTTP 401");
  });

  it.each([null, tokenFixture({ sub: "another-user" })])(
    "stops if the login changes during a file request",
    async (token) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc" }, ...following],
        refreshTokenAtRequest: {
          path: "GET /api/file-storage/public/v2/file?fileId=file-1",
          token,
        },
      });
      expect(result.downloads).toEqual([]);
      expect(
        result.requests.some((request) =>
          /later-task|last-task/.test(request.path),
        ),
      ).toBe(false);
      expect(result.report?.summary.haltedOnTask).not.toBeNull();
    },
  );

  it("honors Stop without starting the next notification", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }, ...following],
      stopAtRequest: "GET /api/file-storage/public/v2/file?fileId=file-1",
    });
    expect(result.report?.summary.outcome).toBe("stopped");
    expect(
      result.requests.some((request) =>
        /later-task|last-task/.test(request.path),
      ),
    ).toBe(false);
    expect(result.requests.every((request) => request.method === "GET")).toBe(
      true,
    );
  });
});
