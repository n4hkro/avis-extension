import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Attachment } from "../src/features/task-processing/engine-types";
import { htmlLetter } from "./fixtures/html-letter";
import { zipFixture } from "./helpers/archive";
import { type FixtureFile, runEngine } from "./helpers/engine-harness";

const runFile = (file: Partial<FixtureFile>, attachments?: Attachment[]) =>
  runEngine({
    tasks: [
      {
        taskType: "ExamineDoc",
        files: [{ id: "file", name: "document.bin", ...file }],
        attachments,
      },
    ],
  });
type Result = Awaited<ReturnType<typeof runEngine>>;
function accepted(result: Result, body?: FixtureFile["body"]) {
  expect(result.report?.summary.outcome, result.state?.error ?? "").toBe(
    "success",
  );
  expect(result.downloads).toHaveLength(1);
  expect(result.report?.results[0]?.readConfirmation?.confirmed).toBe(true);
  if (body !== undefined) {
    expect(result.report?.results[0]?.files[0]?.sha256).toBe(
      createHash("sha256").update(body).digest("hex"),
    );
    expect(result.report?.results[0]?.files[0]?.size).toBe(
      Buffer.byteLength(body),
    );
  }
}
function rejected(result: Result) {
  expect(result.report?.summary.outcome).toBe("error");
  expect(result.downloads).toEqual([]);
  expect(result.requests.every((request) => request.method === "GET")).toBe(
    true,
  );
}
function utf16(
  value: string,
  bigEndian = false,
  bom = true,
): Uint8Array<ArrayBuffer> {
  const bytes = Buffer.from((bom ? "\uFEFF" : "") + value, "utf16le");
  return Uint8Array.from(bigEndian ? bytes.swap16() : bytes);
}

describe("JSON documents are distinct from portal control responses", () => {
  it.each([
    { name: "data.json", contentType: "application/json" },
    { name: "data.JSON", contentType: "APPLICATION/JSON; charset=UTF-8" },
    { name: "data.jsonld", contentType: "application/ld+json" },
    { name: "data.geojson", contentType: "application/geo+json" },
    { name: "data.topojson", contentType: "application/octet-stream" },
    { name: "data.ipynb", contentType: "application/json" },
    { name: "data.har", contentType: "application/json" },
    { name: "data.json", contentType: "text/json" },
    { name: "data.json", contentType: "text/plain" },
  ])("saves declared $name with $contentType unchanged", async (file) => {
    const body =
      '{"error":"a documented error example","errors":[{"line":1}],"label":"Ərizə"}';
    const result = await runFile({ ...file, body });
    accepted(result, body);
    expect(result.report?.results[0]?.files[0]?.verification).toMatchObject({
      type: "JSON",
      valid: true,
    });
  });
  it.each([
    "null",
    "true",
    "42",
    '"mətn"',
    "[]",
    "{}",
    '{"error":1,"error":2}',
    '\uFEFF {"value":1}',
  ])(
    "accepts JSON document syntax %s without treating document keys as API commands",
    async (body) => {
      accepted(
        await runFile({
          name: "data.json",
          contentType: "application/json",
          body,
        }),
        body,
      );
    },
  );
  it.each([
    { fileName: "data.json", name: "document.bin" },
    { name: "document.bin", contentType: "application/vnd.example+json" },
  ])("recognizes JSON through independent metadata %j", async (metadata) => {
    accepted(
      await runFile({ contentType: "application/json", body: '{"value":1}' }, [
        { fileId: "file", ...metadata },
      ]),
    );
  });
  it.each([false, true])(
    "preserves legacy JSON with UTF-16 BOM, big endian=%s",
    async (bigEndian) => {
      const body = utf16('{"mətn":"Ərizə"}', bigEndian);
      accepted(
        await runFile({
          name: "data.json",
          contentType: "application/json",
          body,
        }),
        body,
      );
    },
  );
  it.each([
    { body: '{"truncated":', contentType: "application/json" },
    { body: "", contentType: "application/json" },
    {
      body: "<html><body>Login</body></html>",
      contentType: "application/octet-stream",
    },
    { body: "%PDF-1.7\nwrong file", contentType: "application/octet-stream" },
    {
      body: Uint8Array.from([123, 34, 120, 34, 58, 34, 0xff, 34, 125]),
      contentType: "application/json",
    },
    {
      body: '{"status":503,"detail":"Unavailable"}',
      contentType: "application/problem+json",
    },
  ])(
    "rejects corrupt or unexpected data under a JSON name: %j",
    async (reply) => {
      rejected(await runFile({ name: "data.json", ...reply }));
    },
  );
  it("supports an explicitly declared problem JSON document", async () => {
    accepted(
      await runFile(
        {
          name: "example.json",
          contentType: "application/problem+json",
          body: '{"status":400}',
        },
        [
          {
            fileId: "file",
            name: "example.json",
            contentType: "application/problem+json",
          },
        ],
      ),
    );
  });
  it("bounds JSON syntax verification instead of parsing an oversized document", async () => {
    const result = await runFile({
      name: "large.json",
      contentType: "application/json",
      body: '{"data":"' + "x".repeat(32 * 1024 * 1024) + '"}',
    });
    rejected(result);
    expect(result.report?.results[0]?.files[0]?.error).toContain("33554432");
  });
  it("JSON documents do not relax duplicate-key checks on portal status replies", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [
            {
              id: "file",
              name: "data.json",
              contentType: "application/json",
              body: "{}",
            },
          ],
        },
      ],
      responses: {
        "GET /api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo": [
          {
            contentType: "application/json",
            body: '{"downloaded":false,"downloaded":true,"isRead":false}',
          },
        ],
      },
    });
    rejected(result);
  });
  it.each(["application/json", "application/problem+json", "text/json"])(
    "does not trust response MIME or filename alone: %s",
    async (contentType) => {
      rejected(
        await runFile({
          body: '{"error":"unavailable"}',
          contentType,
          headers: {
            "content-disposition": 'attachment; filename="data.json"',
          },
        }),
      );
    },
  );
  it.each([
    { name: "signed.adoc" },
    { fileName: "report.pdf" },
    { contentType: "application/zip" },
  ])("JSON cannot hide a conflicting format alias %j", async (conflict) => {
    rejected(
      await runFile(
        { body: "{}", name: "data.json", contentType: "application/json" },
        [
          { fileId: "file", name: "data.json" },
          { fileId: "file", ...conflict },
        ],
      ),
    );
  });
  it("JSON Content-Disposition cannot hide a PDF declaration", async () => {
    rejected(
      await runFile({
        name: "data.json",
        body: "{}",
        contentType: "application/json",
        headers: { "content-disposition": 'attachment; filename="report.pdf"' },
      }),
    );
  });
});

describe("text encodings, HTML fragments and long preambles", () => {
  const longHtml =
    " \r\n".repeat(5000) + "<!--" + "x".repeat(200_000) + "-->\n" + htmlLetter;
  const htmlVariants = [
    { label: "UTF-8 BOM", body: "\uFEFF" + htmlLetter },
    { label: "UTF-16LE BOM", body: utf16(htmlLetter) },
    { label: "UTF-16BE BOM", body: utf16(htmlLetter, true) },
    {
      label: "UTF-16LE charset",
      body: utf16(htmlLetter, false, false),
      contentType: "text/html; charset=utf-16le",
    },
    {
      label: "UTF-16BE charset",
      body: utf16(htmlLetter, true, false),
      contentType: "text/html; charset=utf-16be",
    },
    { label: "long whitespace and comment", body: longHtml },
    {
      label: "long XML instruction",
      body:
        '<?xml version="1.0"?><?export ' +
        "x".repeat(70_000) +
        "?>" +
        htmlLetter,
    },
    { label: "table fragment", body: "<table><tr><td>Ərizə</td></tr></table>" },
    { label: "heading fragment", body: "<h1>Ərizə</h1><p>Mətn</p>" },
    {
      label: "comment at chunk boundary",
      body: " ".repeat(8190) + "<!--test-->" + htmlLetter,
    },
  ];
  it("accepts custom HTML fragment elements in a declared document", async () => {
    const body = "<letter-content>Ərizə</letter-content>";
    accepted(
      await runFile({ name: "fragment.html", contentType: "text/html", body }),
      body,
    );
  });
  it.each(htmlVariants)(
    "preserves declared HTML: $label",
    async ({ body, contentType }) => {
      accepted(
        await runFile({
          name: "letter.htm",
          contentType: contentType ?? "text/html",
          body,
        }),
        body,
      );
    },
  );
  it.each(htmlVariants)(
    "rejects undeclared HTML hidden by $label",
    async ({ body }) => {
      rejected(
        await runFile({
          name: "document.bin",
          contentType: "application/octet-stream",
          body,
        }),
      );
    },
  );
  it.each([false, true])(
    "detects an unexpected UTF-16 JSON error (BE=%s)",
    async (bigEndian) => {
      rejected(
        await runFile({
          body: utf16('{"error":"unavailable"}', bigEndian),
          contentType: "application/octet-stream",
        }),
      );
    },
  );
  it.each([
    { name: "source.txt", contentType: "text/plain", body: htmlLetter },
    {
      name: "errors.log",
      contentType: "text/plain",
      body: '{"errors":["recorded failure"]}',
    },
    { name: "record.csv", contentType: "text/csv", body: "PK,AZ\n1,2" },
    {
      name: "codes.tsv",
      contentType: "text/tab-separated-values",
      body: "PK\tAZ\n1\t2",
    },
    { name: "notes.md", contentType: "text/markdown", body: "<h1>Notes</h1>" },
    {
      name: "settings.yaml",
      contentType: "application/yaml",
      body: '{"error":"config value"}',
    },
    {
      name: "events.jsonl",
      contentType: "application/x-ndjson",
      body: '{"error":"log event"}\n',
    },
    { name: "document.xml", contentType: "application/xml", body: htmlLetter },
    {
      name: "header.xml",
      contentType: "application/xml",
      body: "<header><entry>XML data</entry></header>",
    },
    {
      name: "body.xml",
      contentType: "application/octet-stream",
      body: "<body><entry>XML data</entry></body>",
    },
    {
      name: "table.xml",
      contentType: "text/xml",
      body: "<table><entry>XML data</entry></table>",
    },
    {
      name: "export.doc",
      contentType: "application/msword",
      body: '<html xmlns:w="urn:schemas-microsoft-com:office:word"><body>Letter</body></html>',
    },
    {
      name: "export.xls",
      contentType: "text/html",
      body: '<html xmlns:x="urn:schemas-microsoft-com:office:excel"><body><table><tr><td>1</td></tr></table></body></html>',
    },
  ])(
    "does not confuse a declared $name document with a server response",
    async (file) => {
      accepted(await runFile(file), file.body);
    },
  );
  it.each(["source.txt", "document.xml", "export.doc", "export.xls"])(
    "still rejects an HTML login response for %s",
    async (name) => {
      rejected(
        await runFile({
          name,
          contentType: "text/html",
          body: "<html><body>Login</body></html>",
        }),
      );
    },
  );
  it.each(["letter.htm", "report.pdf", "package.zip", "signed.adoc"])(
    "cannot hide a stronger %s format behind a text alias",
    async (name) => {
      rejected(
        await runFile(
          {
            name: "errors.txt",
            contentType: "text/plain",
            body: '{"error":"unavailable"}',
          },
          [
            { fileId: "file", name: "errors.txt" },
            { fileId: "file", name },
          ],
        ),
      );
    },
  );
  it.each([
    "PK",
    "PK records\n1,2",
    "PK\u0003plain text",
    "PK\u0005plain text",
  ])("does not infer an archive from two text bytes: %j", async (body) => {
    accepted(
      await runFile({ name: "document.txt", contentType: "text/plain", body }),
      body,
    );
  });
});

describe("common binary and packaged attachment formats", () => {
  it.each([
    {
      name: "letter.docx",
      contentType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      path: "word/document.xml",
    },
    {
      name: "book.xlsx",
      contentType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      path: "xl/workbook.xml",
    },
    {
      name: "deck.pptx",
      contentType:
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      path: "ppt/presentation.xml",
    },
    {
      name: "letter.odt",
      contentType: "application/vnd.oasis.opendocument.text",
      path: "content.xml",
    },
    {
      name: "book.ods",
      contentType: "application/vnd.oasis.opendocument.spreadsheet",
      path: "content.xml",
    },
    {
      name: "book.epub",
      contentType: "application/epub+zip",
      path: "META-INF/container.xml",
    },
    { name: "files.zip", contentType: "application/zip", path: "letter.txt" },
  ])("checks the actual ZIP container for $name", async ({ path, ...file }) => {
    const body = zipFixture([
      ...(/\.(?:docx|xlsx|pptx)$/.test(file.name)
        ? [
            { name: "[Content_Types].xml", body: "<Types/>" },
            { name: "_rels/.rels", body: "<Relationships/>" },
          ]
        : /\.(?:odt|ods|epub)$/.test(file.name)
          ? [
              { name: "mimetype", body: file.contentType },
              { name: "META-INF/manifest.xml", body: "<manifest/>" },
            ]
          : []),
      {
        name: path,
        body: "<document>fixture</document>",
        method: 8,
        flags: 0x808,
      },
    ]);
    const result = await runFile({ ...file, body });
    accepted(result, body);
    expect(result.report?.results[0]?.files[0]?.verification).toMatchObject({
      type: "ZIP",
      valid: true,
    });
  });
  it.each([
    {
      name: "letter.doc",
      contentType: "application/msword",
      magic: "d0cf11e0a1b11ae1",
    },
    {
      name: "book.xls",
      contentType: "application/vnd.ms-excel",
      magic: "d0cf11e0a1b11ae1",
    },
    {
      name: "message.msg",
      contentType: "application/vnd.ms-outlook",
      magic: "d0cf11e0a1b11ae1",
    },
    {
      name: "photo.jpg",
      contentType: "image/jpeg",
      magic: "ffd8ffe000104a46494600",
    },
    { name: "photo.png", contentType: "image/png", magic: "89504e470d0a1a0a" },
    { name: "scan.tif", contentType: "image/tiff", magic: "49492a00" },
    {
      name: "files.rar",
      contentType: "application/x-compressed",
      magic: "526172211a070100",
    },
    {
      name: "files.7z",
      contentType: "application/x-7z-compressed",
      magic: "377abcaf271c",
    },
  ])("rejects a signature-only truncated $name", async ({ magic, ...file }) => {
    const body = Uint8Array.from(Buffer.from(magic, "hex"));
    const result = await runFile({ ...file, body });
    rejected(result);
  });
  it.each([
    {
      name: "letter.rtf",
      contentType: "application/rtf",
      body: "{\\rtf1\\ansi A letter}",
    },
    {
      name: "vector.svg",
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg"><text>Letter</text></svg>',
    },
    {
      name: "records.xml",
      contentType: "application/xml",
      body: '<?xml version="1.0"?><records><error>document data</error></records>',
    },
    {
      name: "message.eml",
      contentType: "message/rfc822",
      body: "From: fixture@example.test\r\nContent-Type: text/html\r\n\r\n<html>Letter</html>",
    },
  ])("preserves the bytes of $name", async (file) => {
    accepted(await runFile(file), file.body);
  });
  it.each(["report.pdf", "files.zip", "signed.adoc"])(
    "rejects malformed declared %s",
    async (name) => {
      rejected(
        await runFile({
          name,
          body: "PK ordinary text",
          contentType: "application/octet-stream",
        }),
      );
    },
  );
  it("continues after one malformed format and marks only completed notifications read", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [
            {
              id: "bad",
              name: "broken.json",
              contentType: "application/json",
              body: "{",
            },
          ],
        },
        {
          taskType: "ExamineDoc",
          files: [
            {
              id: "json",
              name: "records.json",
              contentType: "application/json",
              body: '{"error":"documented example"}',
            },
            {
              id: "html",
              name: "letter.htm",
              contentType: "text/html",
              body: utf16(htmlLetter),
            },
          ],
        },
        {
          taskType: "IntDocExamine",
          files: [
            {
              id: "csv",
              name: "codes.csv",
              contentType: "text/csv",
              body: "PK,AZ\n1,2",
            },
          ],
        },
      ],
    });
    expect(result.report?.summary).toMatchObject({
      completedWithErrors: true,
      taskErrors: 1,
      readMarkedTotal: 2,
      filesDownloadedCompleted: 3,
    });
    expect(result.report?.results.map((task) => task.status)).toEqual([
      "DOWNLOAD_INCOMPLETE",
      "READ_MARKED",
      "READ_MARKED",
    ]);
    expect(
      result.requests
        .filter((request) => request.method !== "GET")
        .every((request) => !request.path.includes("task-1")),
    ).toBe(true);
  });
});

// Optional replay of only attachment metadata, body bytes and safe response
// headers from avis.zip / avis-examinedoc.zip. No captured scripts or tokens.
const captureIndex = process.env.AVIS_ATTACHMENT_CAPTURE_INDEX;
interface CapturedFile {
  key: string;
  fileId: string;
  attachments: Attachment[];
  headers: Record<string, string>;
  sha256: string;
  size: number;
  path: string;
}
const captures: CapturedFile[] = captureIndex
  ? JSON.parse(readFileSync(captureIndex, "utf8"))
  : [];
describe.skipIf(!captureIndex)("private attachment corpus replay", () => {
  it.each(captures.filter((c) => c.key === "avis-38" || c.key === "avis-141"))(
    "rejects truncated original $key with a corrected HTTP length",
    async (capture) => {
      const original = readFileSync(
        resolve(dirname(captureIndex!), capture.path),
      );
      expect(createHash("sha256").update(original).digest("hex")).toBe(
        capture.sha256,
      );
      const body = Uint8Array.from(original.subarray(0, original.length - 16));
      const result = await runFile({
        name: capture.key === "avis-38" ? "truncated.rar" : "truncated.jpg",
        body,
        headers: { "content-length": String(body.length) },
      });
      rejected(result);
    },
  );
  it("rejects original RAR header CRC damage without changing its length", async () => {
    const capture = captures.find((c) => c.key === "avis-38")!;
    const body = Uint8Array.from(
      readFileSync(resolve(dirname(captureIndex!), capture.path)),
    );
    expect(createHash("sha256").update(body).digest("hex")).toBe(
      capture.sha256,
    );
    body[8] = body[8]! ^ 1;
    rejected(await runFile({ name: "crc.rar", body }));
  });
  it.each(captures)("replays exact response $key", async (capture) => {
    const body = Uint8Array.from(
      readFileSync(resolve(dirname(captureIndex!), capture.path)),
    );
    expect(body.length).toBe(capture.size);
    expect(createHash("sha256").update(body).digest("hex")).toBe(
      capture.sha256,
    );
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [
            {
              id: capture.fileId,
              name: String(
                capture.attachments[0]?.name ??
                  capture.attachments[0]?.fileName ??
                  "document.bin",
              ),
              body,
              headers: capture.headers,
              contentType: capture.headers["content-type"],
            },
          ],
          attachments: capture.attachments,
        },
      ],
    });
    accepted(result, body);
    if (result.report?.results[0]?.files[0]?.verification?.type === "BDOC") {
      expect(
        result.report.results[0].files[0].verification.cryptoSignatureVerified,
      ).toBe(true);
      expect(result.downloads[0]?.name).toMatch(/\.(?:adoc|bdoc)$/i);
    }
  });
});
