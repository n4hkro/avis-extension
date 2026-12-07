import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Attachment } from "../src/features/task-processing/engine-types";
import { htmlLetter as letter } from "./fixtures/html-letter";
import {
  type FixtureFile,
  runEngine,
  type TaskFixture,
} from "./helpers/engine-harness";

const htmlFile: FixtureFile = {
  id: "html-file",
  name: "letter.htm",
  contentType: "text/html",
  body: letter,
  headers: {
    "content-disposition":
      "attachment;filename=letter.htm;filename*=UTF-8''letter.htm",
    "content-length": String(Buffer.byteLength(letter)),
  },
};
const later = { taskType: "ExamineDoc", taskId: "later-task" };
const runHtml = (file: FixtureFile, attachments?: Attachment[]) =>
  runEngine({
    tasks: [{ taskType: "ExamineDoc", files: [file], attachments }],
  });

function expectBlocked(result: Awaited<ReturnType<typeof runEngine>>) {
  expect(result.report?.summary.outcome).toBe("error");
  expect(result.downloads).toEqual([]);
  expect(result.requests.every((request) => request.method === "GET")).toBe(
    true,
  );
  expect(
    result.requests.some((request) => request.path.includes("later-task")),
  ).toBe(false);
}

describe("HTML attachments declared by portal metadata", () => {
  it("downloads the captured letter shape and marks ExamineDoc read after confirmation", async () => {
    const result = await runHtml(htmlFile);
    expect(result.report?.summary.outcome).toBe("success");
    expect(result.downloads.map((file) => file.name)).toEqual(["letter.htm"]);
    const task = result.report?.results[0];
    expect(task?.status).toBe("READ_MARKED");
    expect(task?.downloadConfirmation?.confirmed).toBe(true);
    expect(task?.readConfirmation?.confirmed).toBe(true);
    expect(task?.files[0]).toMatchObject({
      status: "DOWNLOAD_COMPLETED",
      contentType: "text/html",
      size: Buffer.byteLength(letter),
      sha256: createHash("sha256").update(letter).digest("hex"),
      verification: { type: "HTML", valid: null },
    });
    expect(
      result.requests
        .filter((request) => request.method !== "GET")
        .map((request) => request.path),
    ).toEqual(["/api/karg/public/v1/incoming/tasks/exec/task-1/markAsRead"]);
  });

  it.each([
    { name: "letter.HTML", contentType: "TEXT/HTML; charset=UTF-8" },
    { name: "letter.xhtml", contentType: "application/xhtml+xml" },
    { name: "letter.htm", contentType: "application/octet-stream" },
    { name: "letter.htm", contentType: "text/plain" },
  ])("accepts declared $name with $contentType", async (file) => {
    const result = await runHtml({ ...htmlFile, ...file });
    expect(result.report?.summary.outcome).toBe("success");
    expect(result.downloads[0]?.name).toBe(file.name);
  });

  it.each([
    { name: "letter.htm" },
    { name: "document.bin", fileName: "letter.html" },
    { name: "document.bin", contentType: "text/html; charset=utf-8" },
    { name: "", contentType: "application/xhtml+xml" },
  ])("uses metadata names or MIME to identify HTML: %j", async (metadata) => {
    const result = await runHtml(htmlFile, [
      { fileId: htmlFile.id, main: true, ...metadata },
    ]);
    expect(result.report?.summary.outcome).toBe("success");
    expect(result.report?.results[0]?.files[0]?.verification?.type).toBe(
      "HTML",
    );
  });

  it("supports mixed PDF and HTML attachments in all supported task types", async () => {
    const tasks: TaskFixture[] = [
      "AdminDocReview",
      "ExamineDoc",
      "IntDocExamine",
      "OutDocExamine",
    ].map((taskType, index) => ({
      taskType,
      files: [
        { id: "pdf-" + index, name: "main.pdf" },
        { ...htmlFile, id: "html-" + index },
      ],
    }));
    const result = await runEngine({ tasks });
    expect(result.report?.summary.outcome).toBe("success");
    expect(result.report?.summary.filesDownloadedCompleted).toBe(8);
    expect(result.report?.summary.readMarkedTotal).toBe(4);
  });

  it.each(["text/html", "application/xhtml+xml", "application/octet-stream"])(
    "blocks undeclared HTML with %s even with an HTML Content-Disposition",
    async (contentType) => {
      expectBlocked(
        await runEngine({
          tasks: [
            {
              taskType: "ExamineDoc",
              files: [{ ...htmlFile, name: "document.bin", contentType }],
            },
          ],
        }),
      );
    },
  );

  it.each([
    { name: "other.pdf" },
    { fileName: "other.bdoc" },
    { contentType: "application/pdf" },
    { contentType: "application/zip" },
  ])("cannot bypass stronger format declarations: %j", async (conflict) => {
    expectBlocked(
      await runHtml(htmlFile, [
        { fileId: htmlFile.id, name: "letter.htm", main: true, ...conflict },
      ]),
    );
  });

  it("cannot hide a PDF declaration in Content-Disposition", async () => {
    expectBlocked(
      await runHtml({
        ...htmlFile,
        headers: {
          "content-disposition": 'attachment; filename="document.pdf"',
        },
      }),
    );
  });

  it.each([
    { body: '{"error":"unavailable"}', contentType: "application/json" },
    {
      body: '{"error":"unavailable"}',
      contentType: "application/octet-stream",
    },
    { body: "not the requested HTML document", contentType: "text/html" },
    { body: "%PDF-1.7\nwrong file", contentType: "application/pdf" },
    { body: "", contentType: "text/html" },
  ])("rejects a non-document body under an HTML name: %j", async (reply) => {
    expectBlocked(await runHtml({ ...htmlFile, ...reply, headers: {} }));
  });

  it("does not mark read after an HTML download is interrupted", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc", files: [htmlFile] }, later],
      downloadError: "NETWORK_FAILED",
    });
    expect(result.report?.summary.filesDownloadedCompleted).toBe(0);
    expect(result.report?.summary.readMarkedTotal).toBe(0);
    expect(result.state?.error).toContain("NETWORK_FAILED");
    expect(result.requests.every((request) => request.method === "GET")).toBe(
      true,
    );
  });
});

// Optional private replay, prepared locally from the supplied ZIP. Only the
// captured attachment metadata/body/headers are replayed; server transitions
// are modeled by the harness. Captured credentials are never loaded.
const capturePath = process.env.AVIS_EXAMINEDOC_FIXTURE;
it.skipIf(!capturePath)(
  "replays the exact locally captured HTML attachment bytes",
  async () => {
    const capture = JSON.parse(readFileSync(capturePath!, "utf8")) as {
      attachments: Attachment[];
      file: FixtureFile;
      sha256: string;
    };
    const result = await runHtml(capture.file, capture.attachments);
    expect(result.report?.summary.outcome).toBe("success");
    expect(result.report?.results[0]?.files[0]?.sha256).toBe(capture.sha256);
    expect(result.report?.results[0]?.readConfirmation?.confirmed).toBe(true);
  },
);
