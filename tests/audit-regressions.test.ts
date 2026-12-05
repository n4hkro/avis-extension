import { describe, expect, it } from "vitest";
import { signedBdocFixture, zipFixture } from "./helpers/archive";
import { runBadges } from "./helpers/badge-harness";
import { fakeToken, runEngine, tokenFixture } from "./helpers/engine-harness";

const filePath = "/api/file-storage/public/v2/file?fileId=file-1";
const adminDownloaded =
  "/api/order/public/v1/tasks/review/downloaded/number-task-1";
const adminComplete =
  "/api/order/public/v1/tasks/review/complete/number-task-1";
const examineStatus =
  "/api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo";
const examineRead = "/api/karg/public/v1/incoming/tasks/exec/task-1/markAsRead";
const later = { taskType: "IntDocExamine", taskId: "later-task" };

describe("audited workflow regressions", () => {
  it("rejects a malformed status response before downloading (11)", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }, later],
      responses: {
        ["GET " + examineStatus]: [
          { json: { downloaded: "true", isRead: false } },
        ],
      },
    });
    expect(result.report?.results[0]?.status).toBe("TASK_ERROR");
    expect(result.downloads).toEqual([]);
    expect(
      result.requests.some((request) => request.path.includes("later-task")),
    ).toBe(false);
  });
  it("does not complete AdminDocReview after stop during downloaded PUT (2)", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "AdminDocReview" }, later],
      stopAtRequest: "PUT " + adminDownloaded,
    });
    expect(result.report?.results[0]?.status).toBe("STOPPED_BY_USER");
    expect(
      result.requests.some((request) => request.path === adminComplete),
    ).toBe(false);
    expect(
      result.requests.some((request) => request.path.includes("later-task")),
    ).toBe(false);
    expect(result.report?.summary.outcome).toBe("stopped");
  });

  it("does not mark read after stop during the final read status check (2)", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      stopAtRequest: "GET " + examineStatus,
      stopAtOccurrence: 5,
    });
    expect(result.requests.some((request) => request.method === "POST")).toBe(
      false,
    );
    expect(result.report?.results[0]?.status).toBe("STOPPED_BY_USER");
  });

  it.each([
    { cancelDownload: true },
    { downloadError: "USER_CANCELED" },
    { downloadError: "NETWORK_FAILED" },
  ])(
    "requires a completed browser download before read mutation (3): %j",
    async (failure) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc" }, later],
        ...failure,
      });
      expect(result.report?.results[0]?.status).toBe("DOWNLOAD_INCOMPLETE");
      expect(result.report?.summary.filesDownloadedCompleted).toBe(0);
      expect(
        result.requests.filter((request) => request.method !== "GET"),
      ).toEqual([]);
      expect(
        result.requests.some((request) => request.path.includes("later-task")),
      ).toBe(false);
    },
  );

  it.each(["adoc", "bdoc"])(
    "rejects an unsigned ZIP masquerading as .%s (4)",
    async (extension) => {
      const result = await runEngine({
        tasks: [
          {
            taskType: "AdminDocReview",
            files: [
              {
                id: "file-1",
                name: "unsigned." + extension,
                body: zipFixture([
                  { name: "document.pdf", body: "%PDF-1.7\nunsigned" },
                ]),
              },
            ],
          },
        ],
      });
      expect(result.downloads).toEqual([]);
      expect(result.report?.results[0]?.files[0]?.error).toContain("mimetype");
      expect(
        result.requests.filter((request) => request.method !== "GET"),
      ).toEqual([]);
    },
  );

  it("rejects an unsigned payload added to a signed BDOC (5)", async () => {
    const body = await signedBdocFixture({
      extraFiles: [
        { name: "unsigned-extra.pdf", body: "%PDF-1.7\nunsigned extra" },
      ],
    });
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [{ id: "file-1", name: "partial.bdoc", body }],
        },
      ],
    });
    expect(result.report?.results[0]?.files[0]?.error).toContain(
      "imzalanmamış fayllar",
    );
    expect(result.downloads).toEqual([]);
    expect(result.requests.some((request) => request.method === "POST")).toBe(
      false,
    );
  });

  it("does not substitute an EXTRA main flag for MAIN_SIGN (6)", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "AdminDocReview",
          attachments: [
            {
              fileId: "file-1",
              name: "notice.pdf",
              main: true,
              attachmentType: "EXTRA",
            },
          ],
        },
      ],
    });
    expect(result.report?.results[0]?.status).toBe(
      "MAIN_ATTACHMENT_NOT_CONFIRMED",
    );
    expect(
      result.requests.filter((request) => request.method !== "GET"),
    ).toEqual([]);
  });

  it("does not report AdminDocReview read until server metadata confirms it (7)", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "AdminDocReview", neverConfirmRead: true }, later],
    });
    expect(result.report?.results[0]?.status).toBe("SERVER_READ_UNCONFIRMED");
    expect(result.report?.summary.readMarkedTotal).toBe(0);
    expect(result.report?.summary.taskErrors).toBe(1);
    expect(result.report?.summary.outcome).toBe("error");
    expect(result.state?.error).toContain("server oxunmanı təsdiqləmədi");
    expect(
      result.requests.some((request) => request.path.includes("later-task")),
    ).toBe(false);
  });

  it.each([
    {
      taskType: "AdminDocReview",
      path: "/api/order/public/v1/tasks/exec/review/number-task-1",
    },
    { taskType: "ExamineDoc", path: examineStatus },
    {
      taskType: "IntDocExamine",
      path: "/api/internal/public/v1/tasks/acquaintce/task-1",
    },
    {
      taskType: "OutDocExamine",
      path: "/api/outgoing/public/v1/tasks/acquaintance/task-1",
    },
  ])(
    "halts on status authorization failure for $taskType (11)",
    async ({ taskType, path }) => {
      const result = await runEngine({
        tasks: [{ taskType }, later],
        responses: { ["GET " + path]: [{ status: 403 }] },
      });
      expect(result.report?.results[0]?.status).toBe("TASK_ERROR");
      expect(result.report?.summary.outcome).toBe("error");
      expect(result.downloads).toEqual([]);
      expect(
        result.requests.some((request) => request.path.includes("later-task")),
      ).toBe(false);
    },
  );

  it("loads current actions after the download rather than caching pre-download permission (12)", async () => {
    const path =
      "/api/order/public/v1/tasks/adminDocReview/number-task-1/actions";
    const result = await runEngine({
      tasks: [{ taskType: "AdminDocReview" }],
      responses: {
        ["GET " + path]: [{ json: { reviewComplete: true } }],
      },
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    const actionIndex = result.requests.findIndex(
      (request) => request.path === path,
    );
    expect(actionIndex).toBeGreaterThan(
      result.requests.findIndex((request) =>
        request.path.startsWith("/api/file-storage/"),
      ),
    );
    expect(
      result.requests.filter((request) => request.path === path),
    ).toHaveLength(1);
  });

  it("does not complete when the final reviewComplete permission is false (12)", async () => {
    const path =
      "/api/order/public/v1/tasks/adminDocReview/number-task-1/actions";
    const result = await runEngine({
      tasks: [{ taskType: "AdminDocReview" }],
      responses: {
        ["GET " + path]: [{ json: { reviewComplete: false } }],
      },
    });
    expect(result.report?.results[0]?.status).toBe("TASK_ERROR");
    expect(
      result.requests.some((request) => request.path === adminComplete),
    ).toBe(false);
  });

  it("uses Content-Disposition and checks the recovered PDF format (13)", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "AdminDocReview",
          attachments: [{ fileId: "file-1", attachmentType: "MAIN_SIGN" }],
        },
      ],
      responses: {
        ["GET " + filePath]: [
          {
            body: "not a PDF",
            contentType: "application/octet-stream",
            headers: {
              "content-disposition": "attachment; filename=notice.pdf",
            },
          },
        ],
      },
    });
    expect(result.report?.results[0]?.files[0]?.error).toContain(
      "PDF imzası düzgün deyil",
    );
    expect(result.downloads).toEqual([]);
    expect(
      result.requests.filter((request) => request.method !== "GET"),
    ).toEqual([]);
  });

  it("rejects a declared ZIP expansion above the total limit before extracting (14)", async () => {
    const body = zipFixture([
      {
        name: "large.txt",
        body: "small",
        method: 8,
        declaredSize: 101 * 1024 * 1024,
      },
    ]);
    const result = await runEngine({
      tasks: [
        {
          taskType: "IntDocExamine",
          files: [{ id: "file-1", name: "bomb.zip", body }],
        },
      ],
    });
    expect(result.report?.results[0]?.files[0]?.error).toContain(
      "açılmış ölçüsü",
    );
    expect(result.downloads).toEqual([]);
  });

  it("bounds decompression even when the ZIP size declaration lies (14)", async () => {
    const body = zipFixture([
      {
        name: "expanded.txt",
        body: "a".repeat(1024 * 1024),
        method: 8,
        declaredSize: 1,
      },
    ]);
    const result = await runEngine({
      tasks: [
        {
          taskType: "IntDocExamine",
          files: [{ id: "file-1", name: "lying-size.zip", body }],
        },
      ],
    });
    expect(result.report?.results[0]?.files[0]?.error).toContain(
      "maksimum limitdən böyükdür",
    );
    expect(result.downloads).toEqual([]);
  });

  it("rejects an oversized file response before consuming its body (15)", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      responses: {
        ["GET " + filePath]: [
          {
            body: "%PDF-",
            contentType: "application/pdf",
            headers: { "content-length": String(251 * 1024 * 1024) },
          },
        ],
      },
    });
    expect(result.report?.results[0]?.files[0]?.error).toContain(
      "maksimum limitdən böyükdür",
    );
    expect(result.downloads).toEqual([]);
  });

  it.each([
    { taskType: "ExamineDoc", key: "GET " + examineStatus },
    { taskType: "AdminDocReview", key: "PUT " + adminDownloaded },
    { taskType: "ExamineDoc", key: "POST " + examineRead },
  ])("bounds a stalled $key request (16)", async ({ taskType, key }) => {
    const result = await runEngine({
      tasks: [{ taskType }, later],
      timeoutAtRequest: key,
    });
    expect(result.report?.results[0]?.status).toBe("TASK_ERROR");
    expect(result.running).toBe(false);
    expect(
      result.requests.some((request) => request.path.includes("later-task")),
    ).toBe(false);
    if (!key.startsWith("GET"))
      expect(
        result.requests.filter(
          (request) => request.method + " " + request.path === key,
        ),
      ).toHaveLength(1);
  });

  it("bounds a stalled file body as well as response headers (16)", async () => {
    const key = "GET " + filePath;
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      timeoutAtRequest: key,
      responses: {
        [key]: [{ stallBody: true, contentType: "application/pdf" }],
      },
    });
    expect(result.report?.results[0]?.files[0]?.error).toContain("vaxt limiti");
    expect(result.downloads).toEqual([]);
  });

  it("uses the current session after token refresh (17)", async () => {
    const updated = tokenFixture({ iat: 100, exp: 200 });
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      refreshTokenAtRequest: { path: "GET " + filePath, token: updated },
    });
    expect(result.requests[0]?.headers.authorization).toBe(
      "Bearer " + fakeToken,
    );
    expect(
      result.requests.find((request) => request.method === "POST")?.headers
        .authorization,
    ).toBe("Bearer " + updated);
  });

  it.each(["AdminDocReview", "ExamineDoc", "IntDocExamine", "OutDocExamine"])(
    "has an explicit NO_ATTACHMENTS result for %s (18)",
    async (taskType) => {
      const result = await runEngine({
        tasks: [
          { taskType, files: [], attachments: [], initialDownloaded: true },
        ],
      });
      expect(result.report?.results[0]?.status).toBe("NO_ATTACHMENTS");
      expect(result.report?.summary.outcome).toBe("error");
      expect(
        result.requests.filter((request) => request.method !== "GET"),
      ).toEqual([]);
    },
  );

  it.each([14, 18, 22])(
    "rejects corrupted local ZIP header field at %s (23)",
    async (offset) => {
      const body = zipFixture([{ name: "document.txt", body: "document" }]);
      new DataView(body.buffer).setUint32(offset, 0x12345678, true);
      const result = await runEngine({
        tasks: [
          {
            taskType: "IntDocExamine",
            files: [{ id: "file-1", name: "corrupt.zip", body }],
          },
        ],
      });
      expect(result.report?.results[0]?.files[0]?.error).toContain("header");
      expect(result.downloads).toEqual([]);
    },
  );

  it.each([2, 3, 5])(
    "counts an already-read race at check %s (26)",
    async (readOnStatusCall) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc", readOnStatusCall }],
      });
      expect(result.report?.summary.skippedAlreadyRead).toBe(1);
    },
  );

  it("clears a recycled row's stale task badge (27)", async () => {
    const result = await runBadges(
      {
        html: '<table><tbody><tr data-row-key="ExamineDoc#doc#task#NEW"><td>Notice</td></tr></tbody></table>',
      },
      [{ type: "key", selector: "tr", value: "not-a-task" }],
    );
    expect(result.initial.badges).toHaveLength(1);
    expect(result.final.badges).toEqual([]);
  });
});
