import { describe, expect, it } from "vitest";
import { DownloadRequestSchema } from "../src/shared/protocol";
import { runEngine } from "./helpers/engine-harness";

const MiB = 1024 * 1024;
const largeDetails = "x".repeat(2 * MiB + 128);
const routes = [
  {
    taskType: "AdminDocReview",
    status: "/api/order/public/v1/tasks/exec/review/number-task-1",
    attachments: "/api/order/public/v1/primary/document-1/attachmentFiles",
  },
  {
    taskType: "ExamineDoc",
    status: "/api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo",
    attachments:
      "/api/karg/public/v1/incoming/documents/document-1/attachmentFiles",
  },
  {
    taskType: "IntDocExamine",
    status: "/api/internal/public/v1/tasks/acquaintce/task-1",
    attachments: "/api/internal/public/v1/documents/document-1/attachmentFiles",
  },
  {
    taskType: "OutDocExamine",
    status: "/api/outgoing/public/v1/tasks/acquaintance/task-1",
    attachments: "/api/outgoing/public/v1/documents/document-1/attachmentFiles",
  },
];

describe("portal JSON responses larger than the old 2 MiB ceiling", () => {
  it.each(routes)(
    "accepts a streamed $taskType status response without Content-Length",
    async ({ taskType, status }) => {
      const result = await runEngine({
        tasks: [{ taskType }],
        responses: {
          ["GET " + status]: [
            {
              json: {
                ...(taskType === "OutDocExamine"
                  ? { isDownloaded: false }
                  : { downloaded: false }),
                isRead: false,
                details: largeDetails,
              },
            },
          ],
        },
      });
      expect(result.report?.summary.outcome).toBe("success");
      expect(result.report?.summary.filesDownloadedCompleted).toBe(1);
    },
  );

  it.each(routes)(
    "accepts a $taskType attachment list larger than 2 MiB",
    async ({ taskType, attachments }) => {
      const files = [
        {
          fileId: "file-1",
          name: "notice.pdf",
          attachmentType: "MAIN_SIGN",
          main: true,
          details: largeDetails,
        },
      ];
      const json =
        taskType === "AdminDocReview" ? files : { attachmentFiles: files };
      const result = await runEngine({
        tasks: [{ taskType, attachments: files }],
        responses: {
          ["GET " + attachments]: [
            { json, reportedBlobSize: Buffer.byteLength(JSON.stringify(json)) },
          ],
        },
      });
      expect(result.report?.summary.outcome).toBe("success");
      expect(result.downloads.map((file) => file.name)).toEqual(["notice.pdf"]);
    },
  );

  it("still rejects excessive JSON and identifies the endpoint and actual limit", async () => {
    const path = routes[3]!.status;
    const result = await runEngine({
      tasks: [{ taskType: "OutDocExamine" }],
      responses: {
        ["GET " + path]: [
          {
            json: { isDownloaded: false },
            reportedBlobSize: 32 * MiB + 1,
          },
        ],
      },
    });
    expect(result.state?.error).toContain(path);
    expect(result.state?.error).toContain("32 MiB");
    expect(result.downloads).toEqual([]);
    expect(result.requests.every((request) => request.method === "GET")).toBe(
      true,
    );
  });
});

describe("extension-initiated downloads and actionable failure reporting", () => {
  it("downloads every selected file even when the page blocks synthetic link clicks", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "OutDocExamine",
          files: [
            { id: "file-1", name: "first.pdf" },
            { id: "file-2", name: "second.pdf" },
          ],
        },
      ],
      blockPageDownloads: true,
    });
    expect(result.report?.summary.outcome).toBe("success");
    expect(result.downloads.map((file) => file.name)).toEqual([
      "first.pdf",
      "second.pdf",
    ]);
  });

  it("shows the file name and browser error when native download startup fails", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      downloadStartError: "Native download permission denied",
    });
    expect(result.report?.summary.outcome).toBe("error");
    expect(result.state?.error).toContain("notice.pdf");
    expect(result.state?.error).toContain("Native download permission denied");
    expect(result.downloads).toEqual([]);
    expect(result.requests.every((request) => request.method === "GET")).toBe(
      true,
    );
  });

  it("preserves the exact completion failure in the panel's run error", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      downloadError: "NETWORK_FAILED",
    });
    expect(result.state?.error).toContain("notice.pdf");
    expect(result.state?.error).toContain("NETWORK_FAILED");
    expect(result.report?.summary.filesDownloadedCompleted).toBe(0);
    expect(result.requests.every((request) => request.method === "GET")).toBe(
      true,
    );
  });

  it.each([
    {
      file: { fileId: "file-1", name: "private.pdf", confidential: true },
      reason: "Məxfi qoşma",
    },
    { file: { name: "missing.pdf" }, reason: "fileId yoxdur" },
  ])(
    "explains skipped or unusable attachments: $reason",
    async ({ file, reason }) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc", attachments: [file] }],
      });
      expect(result.state?.error).toContain(file.name);
      expect(result.state?.error).toContain(reason);
      expect(result.downloads).toEqual([]);
      expect(result.requests.every((request) => request.method === "GET")).toBe(
        true,
      );
    },
  );

  it("accepts an explicit native-download request", () => {
    expect(
      DownloadRequestSchema.safeParse({
        type: "download/start",
        url: "blob:https://avis2.taxes.gov.az/fixture",
        fileName: "notice.pdf",
      }).success,
    ).toBe(true);
  });

  it.each(["../outside.pdf", "folder/file.pdf", "folder\\file.pdf", ".", ".."])(
    "requires a basename instead of a download path: %s",
    (fileName) => {
      expect(
        DownloadRequestSchema.safeParse({
          type: "download/start",
          url: "blob:https://avis2.taxes.gov.az/fixture",
          fileName,
        }).success,
      ).toBe(false);
    },
  );
});
