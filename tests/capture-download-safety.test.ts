import { describe, expect, it } from "vitest";
import type { Attachment } from "../src/features/task-processing/engine-types";
import { signedBdocFixture, zipFixture } from "./helpers/archive";
import { type FixtureResponse, runEngine } from "./helpers/engine-harness";

const contracts = [
  {
    type: "AdminDocReview",
    attachments: "/api/order/public/v1/primary/document-1/attachmentFiles",
  },
  {
    type: "ExamineDoc",
    attachments:
      "/api/karg/public/v1/incoming/documents/document-1/attachmentFiles",
  },
  {
    type: "IntDocExamine",
    attachments: "/api/internal/public/v1/documents/document-1/attachmentFiles",
  },
  {
    type: "OutDocExamine",
    attachments: "/api/outgoing/public/v1/documents/document-1/attachmentFiles",
  },
];
const later = { taskType: "ExamineDoc", taskId: "later-task" };
const files = [
  { id: "file-1", name: "main.pdf" },
  { id: "file-2", name: "extra.pdf" },
];
const original: Attachment[] = files.map((file, index) => ({
  fileId: file.id,
  name: file.name,
  main: index === 0,
  attachmentType: index === 0 ? "MAIN_SIGN" : "ADDENDUM",
  fileHash: "version-1",
}));
const filePath = "/api/file-storage/public/v2/file?fileId=file-1";
const list = (type: string, attachments: Attachment[]): FixtureResponse => ({
  json:
    type === "AdminDocReview" ? attachments : { attachmentFiles: attachments },
});
const assertHalted = (requests: { path: string; method: string }[]) => {
  expect(requests.some((request) => request.path.includes("later-task"))).toBe(
    false,
  );
  expect(requests.filter((request) => request.method !== "GET")).toEqual([]);
  expect(
    requests.some((request) => request.path.endsWith("fileId=file-2")),
  ).toBe(false);
};

describe.each(contracts)("download freshness: $type", (contract) => {
  it.each(["confidential", "hash", "removed", "fileName"] as const)(
    "does not save bytes when the manifest changes during the file request: %s",
    async (change) => {
      const changed = original.map((file) => ({ ...file }));
      if (change === "confidential") changed[0]!.isConfidential = true;
      if (change === "hash") changed[0]!.fileHash = "version-2";
      if (change === "removed") changed.shift();
      if (change === "fileName") changed[0]!.fileName = "replacement.adoc";
      const result = await runEngine({
        tasks: [
          { taskType: contract.type, files, attachments: original },
          later,
        ],
        responses: {
          ["GET " + contract.attachments]: [
            list(contract.type, original),
            list(contract.type, changed),
          ],
        },
      });
      expect(result.requests.some((request) => request.path === filePath)).toBe(
        true,
      );
      expect(result.downloads).toEqual([]);
      expect(result.report?.results[0]?.status).toBe("ATTACHMENTS_CHANGED");
      assertHalted(result.requests);
    },
  );

  it.each(["confidential", "hash"] as const)(
    "rechecks before fetching the second file after its %s changes",
    async (change) => {
      const changed = original.map((file) => ({ ...file }));
      if (change === "confidential") changed[1]!.confidential = true;
      else changed[1]!.fileHash = "version-2";
      const result = await runEngine({
        tasks: [
          { taskType: contract.type, files, attachments: original },
          later,
        ],
        responses: {
          ["GET " + contract.attachments]: [
            list(contract.type, original),
            list(contract.type, original),
            list(contract.type, changed),
          ],
        },
      });
      expect(result.downloads.map((file) => file.name)).toEqual(["main.pdf"]);
      expect(result.report?.results[0]?.status).toBe("ATTACHMENTS_CHANGED");
      assertHalted(result.requests);
    },
  );

  it("halts before saving or fetching another file when the fresh list fails", async () => {
    const result = await runEngine({
      tasks: [{ taskType: contract.type, files, attachments: original }, later],
      responses: {
        ["GET " + contract.attachments]: [
          list(contract.type, original),
          { status: 503 },
          { status: 503 },
        ],
      },
    });
    expect(result.downloads).toEqual([]);
    expect(result.report?.results[0]?.status).toBe("TASK_ERROR");
    expect(result.report?.results[0]?.error).toContain("HTTP 503");
    assertHalted(result.requests);
  });

  it("honors stop arriving with the manifest response before the native save", async () => {
    const result = await runEngine({
      tasks: [{ taskType: contract.type, files, attachments: original }, later],
      stopAtRequest: "GET " + contract.attachments,
      stopAtOccurrence: 2,
    });
    expect(result.downloads).toEqual([]);
    expect(result.report?.summary.outcome).toBe("stopped");
    assertHalted(result.requests);
  });
});

describe("all file format declarations are checked", () => {
  it.each<{
    name: string;
    contentType: string;
    headers: Record<string, string>;
  }>([
    { name: "download.bin", contentType: "application/pdf", headers: {} },
    {
      name: "download.bin",
      contentType: "application/octet-stream",
      headers: { "content-disposition": "attachment; filename=notice.pdf" },
    },
    {
      name: "download.bin",
      contentType: "application/octet-stream",
      headers: {
        "content-disposition":
          "attachment; filename=fallback.bin; filename*=UTF-8''notice.pdf",
      },
    },
    {
      name: "download.bin",
      contentType: "application/octet-stream",
      headers: { "content-disposition": "attachment; filename=signed.adoc" },
    },
    {
      name: "download.bin",
      contentType: "application/vnd.bdoc-1.0",
      headers: {},
    },
    { name: "download.bin", contentType: "application/zip", headers: {} },
  ])(
    "rejects a generic name hiding a required format: $contentType $headers",
    async (fixture) => {
      const result = await runEngine({
        tasks: [
          {
            taskType: "ExamineDoc",
            files: [{ id: "file-1", name: fixture.name }],
          },
          later,
        ],
        responses: {
          ["GET " + filePath]: [{ ...fixture, body: "broken binary" }],
        },
      });
      expect(result.downloads).toEqual([]);
      expect(result.report?.results[0]?.status).toBe("DOWNLOAD_INCOMPLETE");
      assertHalted(result.requests);
    },
  );

  it.each(["duplicate", "fileName"])(
    "does not bypass a signed-file requirement in a %s alias",
    async (alias) => {
      const attachments: Attachment[] = [
        { fileId: "file-1", name: "notice.pdf", main: true },
      ];
      if (alias === "duplicate")
        attachments.push({ fileId: "file-1", name: "signed.adoc" });
      else attachments[0]!.fileName = "signed.adoc";
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc", attachments }, later],
      });
      expect(result.downloads).toEqual([]);
      expect(
        result.report?.results[0]?.files.find(
          (file) => file.status === "FILE_ERROR",
        )?.error,
      ).toContain("ZIP");
      assertHalted(result.requests);
    },
  );

  it("still accepts verified BDOC with PDF and signed-container aliases", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [
            {
              id: "file-1",
              name: "notice.pdf",
              body: await signedBdocFixture(),
              contentType: "application/pdf",
            },
          ],
          attachments: [
            { fileId: "file-1", name: "notice.pdf", main: true },
            { fileId: "file-1", name: "signed.adoc" },
          ],
        },
      ],
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    expect(result.downloads.map((file) => file.name)).toEqual(["notice.adoc"]);
    expect(result.report?.results[0]?.files[1]?.verification).toMatchObject({
      type: "BDOC",
      cryptoSignatureVerified: true,
    });
  });

  it("rejects an ordinary ZIP declared as PDF by HTTP even with a .bin name", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [
            {
              id: "file-1",
              name: "download.bin",
              contentType: "application/pdf",
              body: zipFixture([{ name: "file.txt", body: "payload" }]),
            },
          ],
        },
      ],
    });
    expect(result.downloads).toEqual([]);
    expect(result.report?.results[0]?.status).toBe("DOWNLOAD_INCOMPLETE");
  });

  it("recognizes PDF bytes without a format hint", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [{ id: "file-1", name: "download.bin" }],
        },
      ],
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    expect(result.report?.results[0]?.files[0]?.verification).toMatchObject({
      type: "PDF",
      valid: true,
    });
  });
});

describe("complete file and JSON responses", () => {
  it.each([
    { status: 206 },
    { status: 200, headers: { "content-range": "bytes 0-20/100" } },
  ])(
    "rejects a partial action response before sending markAsRead: %j",
    async (reply) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc" }, later],
        responses: {
          "GET /api/karg/public/v1/examineDoc/task-1/actions": [
            { ...reply, json: { examine: true } },
          ],
        },
      });
      expect(result.downloads).toHaveLength(1);
      expect(result.report?.results[0]?.status).toBe("TASK_ERROR");
      assertHalted(result.requests);
    },
  );

  it.each(["100", "3", "invalid"])(
    "rejects a file whose Content-Length is inconsistent: %s",
    async (length) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc" }, later],
        responses: {
          ["GET " + filePath]: [
            {
              body: "%PDF-1.7\nfragment",
              headers: { "content-length": length },
            },
          ],
        },
      });
      expect(result.downloads).toEqual([]);
      expect(result.report?.results[0]?.files[0]?.error).toContain(
        "Content-Length",
      );
      assertHalted(result.requests);
    },
  );

  it("does not compare decoded bytes to an HTTP compressed Content-Length", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc", initialDownloaded: true }],
      responses: {
        ["GET " + filePath]: [
          {
            body: "%PDF-1.7\ndecoded file",
            headers: { "content-length": "3", "content-encoding": "gzip" },
          },
        ],
      },
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    expect(result.downloads).toHaveLength(1);
  });

  it.each([
    { status: 206 },
    { status: 200, headers: { "content-range": "bytes 0-20/100" } },
  ])("rejects partial status JSON: %j", async (reply) => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }, later],
      responses: {
        "GET /api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo": [
          { ...reply, json: { downloaded: false, isRead: false } },
        ],
      },
    });
    expect(result.downloads).toEqual([]);
    expect(result.report?.results[0]?.status).toBe("TASK_ERROR");
    assertHalted(result.requests);
  });

  it.each([false, true])(
    "rejects contradictory ORDER read aliases (familiarized=%s)",
    async (familiarized) => {
      const result = await runEngine({
        tasks: [{ taskType: "AdminDocReview" }, later],
        responses: {
          "GET /api/order/public/v1/tasks/exec/review/number-task-1": [
            { json: { downloaded: true, familiarized, isRead: !familiarized } },
          ],
        },
      });
      expect(result.report?.results[0]?.status).toBe("TASK_ERROR");
      expect(result.report?.summary.skippedAlreadyRead).toBe(0);
      expect(result.downloads).toEqual([]);
      assertHalted(result.requests);
    },
  );

  it("retains the accepted ORDER mutation when read confirmation has conflicting aliases", async () => {
    const unread = {
      json: { downloaded: true, familiarized: false, isRead: false },
    };
    const result = await runEngine({
      tasks: [
        {
          taskType: "AdminDocReview",
          initialDownloaded: true,
          neverConfirmRead: true,
        },
        later,
      ],
      responses: {
        "GET /api/order/public/v1/tasks/exec/review/number-task-1": [
          unread,
          unread,
          unread,
          unread,
          unread,
          { json: { downloaded: true, familiarized: true, isRead: false } },
        ],
      },
    });
    expect(result.report?.results[0]).toMatchObject({
      status: "SERVER_READ_UNCONFIRMED",
      readConfirmation: { accepted: true, confirmed: false },
    });
    expect(result.report?.summary.readMarkedTotal).toBe(0);
    expect(
      result.requests.filter((request) => request.method === "PUT"),
    ).toHaveLength(1);
    expect(
      result.requests.some((request) => request.path.includes("later-task")),
    ).toBe(false);
  });
});
