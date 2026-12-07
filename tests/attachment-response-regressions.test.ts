import { describe, expect, it } from "vitest";
import { pdfDocument } from "./fixtures/pdf-document";
import { type FixtureFile, runEngine } from "./helpers/engine-harness";

const httpError = JSON.stringify({
  status: 500,
  error: "Internal Server Error",
  message: "Storage unavailable",
  path: "/api/file-storage/public/v2/file",
});
const login =
  '<html><head><title>Sign in</title></head><body><form action="/login"><input name="username"><input type="password"></form></body></html>';
const errorHtml =
  "<html><head><title>502 Bad Gateway</title></head><body><h1>502 Bad Gateway</h1></body></html>";
const errorXml =
  "<Error><Code>NoSuchKey</Code><Message>The specified key does not exist.</Message></Error>";
const rejectedFiles: Partial<FixtureFile>[] = [
  {
    name: "letter.doc",
    contentType: "application/msword",
    body: "Storage unavailable",
  },
  {
    name: "book.xls",
    contentType: "application/vnd.ms-excel",
    body: "Storage unavailable",
  },
  {
    name: "record.json",
    contentType: "application/json",
    body: '{"error":"File not found"}',
  },
  {
    name: "source.txt",
    contentType: "text/plain",
    body: '{"message":"Service Unavailable"}',
  },
  { name: "letter.htm", contentType: "text/html", body: errorHtml },
  { name: "source.txt", contentType: "text/plain", body: errorHtml },
  {
    name: "letter.html",
    contentType: "application/octet-stream",
    body: "<!--" + "x".repeat(20000) + "-->" + errorHtml,
  },
  {
    name: "letter.htm",
    contentType: "text/html",
    body: Uint8Array.from(Buffer.from("\uFEFF" + errorHtml, "utf16le")),
  },
  { name: "record.json", contentType: "application/json", body: httpError },
  { name: "errors.txt", contentType: "text/plain", body: httpError },
  {
    name: "document.bin",
    contentType: "application/octet-stream",
    body: JSON.stringify({ status: 503, message: "Service Unavailable" }),
  },
  {
    name: "record.json",
    contentType: "application/json",
    body: '{"applicationErrorCode":"FILE_NOT_FOUND","message":"Missing"}',
  },
  {
    name: "record.json",
    contentType: "application/json",
    body: '{"success":false,"message":"Failed"}',
  },
  { name: "record.xml", contentType: "application/xml", body: errorXml },
  {
    name: "record.bin",
    contentType: "application/octet-stream",
    body: errorXml,
  },
  {
    name: "record.xml",
    contentType: "application/xml",
    body: "<records><entry>broken</records>",
  },
  { name: "record.xml", contentType: "application/xml", body: "not XML" },
  {
    name: "record.xml",
    contentType: "text/html",
    body: "<records>mismatched response</records>",
  },
  { name: "letter.docx", body: "Storage unavailable" },
  { name: "book.xlsx", body: "Storage unavailable" },
  {
    name: "document.bin",
    contentType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    body: "Storage unavailable",
  },
  { name: "photo.png", body: "Storage unavailable" },
  { name: "photo.jpg", body: "Storage unavailable" },
  { name: "files.rar", body: "Storage unavailable" },
  {
    name: "document.bin",
    body: "<center><h2>Storage unavailable</h2></center>",
  },
  {
    name: "letter.htm",
    body: Uint8Array.from([60, 112, 62, 255, 60, 47, 112, 62]),
    contentType: "text/html; charset=utf-8",
  },
];

describe("attachment response re-audit", () => {
  it.each([
    "%PDF-1.7\ntruncated",
    pdfDocument().replace(/%%EOF\s*$/, ""),
    pdfDocument().replace(/startxref\n\d+/, "startxref\n999999999"),
    pdfDocument().replace(/startxref\n\d+/, "startxref\n10"),
  ])("rejects a truncated PDF before marking read", async (body) => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [{ id: "pdf", name: "broken.pdf", body }],
        },
      ],
    });
    expect(result.downloads).toEqual([]);
    expect(result.report?.summary.readMarkedTotal).toBe(0);
  });
  it.each([
    { contentType: "text/html", body: login },
    {
      contentType: "application/json",
      body: '{"status":401,"message":"Unauthorized"}',
    },
  ])(
    "stops on a session rejection in a status response ($contentType)",
    async (response) => {
      const result = await runEngine({
        tasks: [
          { taskType: "ExamineDoc" },
          { taskType: "ExamineDoc", taskId: "next-task" },
        ],
        responses: {
          "GET /api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo": [
            response,
          ],
        },
      });
      expect(result.report?.summary.haltedOnTask).not.toBeNull();
      expect(result.requests.some((r) => r.path.includes("next-task"))).toBe(
        false,
      );
      expect(result.downloads).toEqual([]);
    },
  );

  it.each([
    {
      name: "legacy.doc",
      contentType: "application/msword",
      body: "{\\rtf1\\ansi Letter}",
    },
    {
      name: "legacy.xls",
      contentType: "application/vnd.ms-excel",
      body: '<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet/></Workbook>',
    },
  ])("preserves non-CFB Office exports: $name", async (f) => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc", files: [{ id: "office", ...f }] }],
    });
    expect(result.report?.summary.readMarkedTotal).toBe(1);
  });
  it.each(["Ərizə: <strong>mətn</strong>", "x".repeat(9000) + "<p>mətn</p>"])(
    "accepts declared HTML fragments beginning with text",
    async (body) => {
      const result = await runEngine({
        tasks: [
          {
            taskType: "ExamineDoc",
            files: [
              {
                id: "fragment",
                name: "fragment.html",
                body,
                contentType: "text/html",
              },
            ],
          },
        ],
      });
      expect(result.report?.summary.readMarkedTotal).toBe(1);
      expect(result.downloads).toHaveLength(1);
    },
  );
  it("preserves an ordinary numeric heading and document error fields", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [
            {
              id: "html",
              name: "letter.htm",
              contentType: "text/html",
              body: "<h1>500 manat</h1><p>Ödəniş cədvəli</p>",
            },
            {
              id: "json",
              name: "document.json",
              contentType: "application/json",
              body: '{"error":"documented example","amount":500}',
            },
          ],
        },
      ],
    });
    expect(result.report?.summary.readMarkedTotal).toBe(1);
    expect(result.downloads).toHaveLength(2);
  });

  it.each(["stop", "session"])(
    "interrupts a stalled response promptly on %s",
    async (action) => {
      const started = Date.now();
      const result = await runEngine({
        tasks: [
          { taskType: "ExamineDoc" },
          { taskType: "ExamineDoc", taskId: "next-task" },
        ],
        preparePage: (window) => {
          const original = window.fetch;
          window.fetch = async (input, options) => {
            if (!String(input).includes("file-storage"))
              return original(input, options);
            setTimeout(() => {
              if (action === "stop") window.__AVIS_EXTENSION_STOP__ = true;
              else window.localStorage.removeItem("aztax-jwt");
            }, 50);
            return new Response(new ReadableStream());
          };
        },
      });
      expect(Date.now() - started).toBeLessThan(3000);
      expect(result.downloads).toEqual([]);
      expect(result.report?.summary.haltedOnTask).not.toBeNull();
      expect(result.requests.some((r) => r.path.includes("next-task"))).toBe(
        false,
      );
    },
  );

  it.each(rejectedFiles)(
    "rejects the error or malformed response for $name ($contentType)",
    async (file) => {
      const result = await runEngine({
        tasks: [
          {
            taskType: "ExamineDoc",
            files: [{ id: "bad", name: "document.bin", ...file }],
          },
          { taskType: "ExamineDoc", files: [{ id: "good", name: "next.pdf" }] },
        ],
      });
      expect(result.report?.results[0]?.status).toBe("DOWNLOAD_INCOMPLETE");
      expect(result.report?.results[0]?.error).toBeTruthy();
      expect(result.report?.results[1]?.status).toBe("READ_MARKED");
      expect(result.downloads.map((file) => file.name)).toEqual(["next.pdf"]);
      expect(
        result.requests
          .filter((r) => r.method !== "GET")
          .every((r) => r.path.includes("task-2")),
      ).toBe(true);
    },
  );

  it.each(["AdminDocReview", "ExamineDoc", "IntDocExamine", "OutDocExamine"])(
    "stops the entire queue on a login page in %s",
    async (taskType) => {
      const result = await runEngine({
        tasks: [
          {
            taskType,
            files: [
              {
                id: "bad",
                name: "letter.html",
                contentType: "text/html",
                body: login,
              },
            ],
          },
          { taskType: "ExamineDoc", taskId: "next-task" },
        ],
      });
      expect(result.downloads).toEqual([]);
      expect(result.requests.some((r) => r.path.includes("next-task"))).toBe(
        false,
      );
      expect(result.report?.summary.haltedOnTask).not.toBeNull();
    },
  );

  it("stops on an explicit JSON session rejection even with HTTP 200", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [
            {
              id: "bad",
              name: "data.json",
              contentType: "application/json",
              body: '{"status":401,"message":"Unauthorized"}',
            },
          ],
        },
        { taskType: "ExamineDoc", taskId: "next-task" },
      ],
    });
    expect(result.downloads).toEqual([]);
    expect(result.requests.some((r) => r.path.includes("next-task"))).toBe(
      false,
    );
    expect(result.report?.summary.haltedOnTask).not.toBeNull();
  });

  it("does not let a text alias bypass an Office package declaration", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          attachments: [
            { fileId: "same", name: "notes.txt" },
            { fileId: "same", fileName: "book.xlsx" },
          ],
          files: [
            {
              id: "same",
              name: "notes.txt",
              body: "Plain text",
              contentType: "text/plain",
            },
          ],
        },
      ],
    });
    expect(result.downloads).toEqual([]);
    expect(result.report?.summary.readMarkedTotal).toBe(0);
  });
});
