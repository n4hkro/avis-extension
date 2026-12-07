import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { zipFixture } from "./helpers/archive";
import { type FixtureFile, runEngine } from "./helpers/engine-harness";

const rejected: Partial<FixtureFile>[] = [
  { name: "notes.txt", body: "Service unavailable", contentType: "text/plain" },
  { name: "data.bin", body: "Internal Server Error" },
  { name: "table.csv", body: "Bad Gateway", contentType: "text/csv" },
  {
    name: "notes.txt",
    body: Uint8Array.from([65, 255]),
    contentType: "text/plain; charset=utf-8",
  },
  { name: "notes.txt", body: "prefix <h1>503 Service Unavailable</h1>" },
  {
    name: "error.xml",
    body: '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><s:Fault><faultcode>Server</faultcode><faultstring>Unavailable</faultstring></s:Fault></s:Body></s:Envelope>',
    contentType: "application/xml",
  },
  {
    name: "error.xml",
    body: '<e:Error xmlns:e="urn:storage"><e:Code>NoSuchKey</e:Code><e:Message>Missing</e:Message></e:Error>',
    contentType: "application/xml",
  },
  ...[
    ["letter.doc", "d0cf11e0a1b11ae1"],
    ["book.xls", "d0cf11e0a1b11ae1"],
    ["photo.png", "89504e470d0a1a0a"],
    ["photo.jpg", "ffd8ffe000104a46494600"],
    ["photo.gif", "474946383961"],
    ["scan.tif", "49492a00"],
    ["files.rar", "526172211a070100"],
    ["files.7z", "377abcaf271c"],
  ].map(([name, magic]) => ({
    name,
    body: Uint8Array.from(Buffer.from(magic!, "hex")),
  })),
  {
    name: "letter.docx",
    body: zipFixture([{ name: "error.txt", body: "server failure" }]),
  },
  {
    name: "book.xlsx",
    body: zipFixture([{ name: "word/document.xml", body: "<document/>" }]),
  },
];

describe("deep attachment regression boundaries", () => {
  it("uses real JPEG bytes when HTTP misleadingly declares text/plain", async () => {
    const body = Uint8Array.from(
      readFileSync(new URL("./fixtures/formats/pixels.jpg", import.meta.url)),
    );
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [
            { id: "image", name: "image.jpg", body, contentType: "text/plain" },
          ],
        },
      ],
    });
    expect(result.report?.summary.readMarkedTotal).toBe(1);
  });
  it.each([
    "pixels.png",
    "pixels.jpg",
    "pixels.gif",
    "pixels.tiff",
    "workbook.xls",
    "empty.7z",
  ])(
    "accepts complete synthetic %s bytes and refuses a truncated copy",
    async (name) => {
      const body = Uint8Array.from(
        readFileSync(new URL("./fixtures/formats/" + name, import.meta.url)),
      );
      const good = await runEngine({
        tasks: [
          { taskType: "ExamineDoc", files: [{ id: "good", name, body }] },
        ],
      });
      expect(
        good.report?.summary.readMarkedTotal,
        good.state?.error ?? "",
      ).toBe(1);
      expect(good.report?.results[0]?.files[0]?.verification?.valid).toBeNull();
      expect(good.report?.results[0]?.files[0]?.sha256).toBe(
        createHash("sha256").update(body).digest("hex"),
      );
      const bad = await runEngine({
        tasks: [
          {
            taskType: "ExamineDoc",
            files: [{ id: "bad", name, body: body.slice(0, 16) }],
          },
        ],
      });
      expect(bad.downloads).toEqual([]);
      expect(bad.report?.results[0]?.status).toBe("DOWNLOAD_INCOMPLETE");
    },
  );
  it("rejects PNG CRC damage despite complete header and trailer", async () => {
    const body = Uint8Array.from(
      readFileSync(new URL("./fixtures/formats/pixels.png", import.meta.url)),
    );
    body[45] = body[45]! ^ 1;
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [{ id: "bad", name: "pixels.png", body }],
        },
      ],
    });
    expect(result.downloads).toEqual([]);
  });
  it("rejects TIFF pixel data cut off after a complete directory", async () => {
    const body = Uint8Array.from(
      readFileSync(new URL("./fixtures/formats/pixels.tiff", import.meta.url)),
    );
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [{ id: "bad", name: "pixels.tiff", body: body.slice(0, -1) }],
        },
      ],
    });
    expect(result.downloads).toEqual([]);
  });
  it("does not interpret markup in a JSON document string as an error page", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [
            {
              id: "json",
              name: "template.json",
              contentType: "application/json",
              body: JSON.stringify({
                template: "<h1>Login</h1><form><input type='password'></form>",
              }),
            },
          ],
        },
      ],
    });
    expect(result.report?.summary.readMarkedTotal).toBe(1);
  });
  it.each(rejected)(
    "rejects malformed/error bytes for $name, retaining the reason and continuing",
    async (file) => {
      const result = await runEngine({
        tasks: [
          {
            taskType: "ExamineDoc",
            files: [{ id: "bad", name: "file.bin", ...file }],
          },
          { taskType: "IntDocExamine", taskId: "next-task" },
        ],
      });
      expect(result.report?.results[0]?.status).toBe("DOWNLOAD_INCOMPLETE");
      expect(result.report?.results[0]?.files[0]?.error).toBeTruthy();
      expect(result.report?.results[1]?.status).toBe("READ_MARKED");
      expect(result.downloads).toHaveLength(1);
      expect(
        result.requests
          .filter((r) => r.method !== "GET")
          .every((r) => r.path.includes("next-task")),
      ).toBe(true);
    },
  );

  it.each(["Unauthorized", "Session expired"])(
    "halts for a plain HTTP 200 session rejection: %s",
    async (body) => {
      const result = await runEngine({
        tasks: [
          {
            taskType: "ExamineDoc",
            files: [{ id: "bad", name: "notes.txt", body }],
          },
          { taskType: "ExamineDoc", taskId: "untouched" },
        ],
      });
      expect(result.report?.summary.haltedOnTask).not.toBeNull();
      expect(result.requests.some((r) => r.path.includes("untouched"))).toBe(
        false,
      );
      expect(result.downloads).toEqual([]);
    },
  );

  it.each([
    "Service unavailable examples: see appendix.",
    "status,message\n503,Service unavailable",
    "A report on Unauthorized responses.",
  ])("preserves ordinary document text: %s", async (body) => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [{ id: "good", name: "notes.txt", body }],
        },
      ],
    });
    expect(result.report?.summary.readMarkedTotal).toBe(1);
  });
});
