import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { type FixtureFile, runEngine } from "./helpers/engine-harness";

const types = [
  "AdminDocReview",
  "ExamineDoc",
  "IntDocExamine",
  "OutDocExamine",
];
const next = {
  taskType: "ExamineDoc",
  taskId: "next-task",
  files: [{ id: "next-file", name: "next.txt", body: "Next document" }],
};
const status =
  "GET /api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo";
const read = "POST /api/karg/public/v1/incoming/tasks/exec/task-1/markAsRead";
const auth =
  '{"error":"invalid_token","error_description":"The access token expired"}';
const error =
  '{"error":"server_error","error_description":"Storage unavailable"}';
const lateNamespace = "x".repeat(10000);

describe("independent final attachment review", () => {
  it.each(types)(
    "%s halts on an authentication envelope with a description",
    async (taskType) => {
      const result = await runEngine({
        tasks: [
          {
            taskType,
            files: [
              { id: "auth", name: "reply.json", body: auth },
              { id: "later", name: "later.txt", body: "Later attachment" },
            ],
          },
          next,
        ],
      });
      expect(result.report?.summary.haltedOnTask).toBeTruthy();
      expect(result.report?.summary.readMarkedTotal).toBe(0);
      expect(result.downloads).toEqual([]);
      expect(
        result.requests.some((r) => /next-task|fileId=later/.test(r.path)),
      ).toBe(false);
      expect(result.requests.every((r) => r.method === "GET")).toBe(true);
    },
  );

  it.each([status, read])(
    "halts on described authentication loss at %s",
    async (endpoint) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc" }, next],
        responses: {
          [endpoint]: [{ body: auth, contentType: "application/json" }],
        },
      });
      expect(result.report?.summary.haltedOnTask).toBeTruthy();
      expect(result.report?.summary.readMarkedTotal).toBe(0);
      expect(result.requests.some((r) => r.path.includes("next-task"))).toBe(
        false,
      );
      expect(
        result.requests.filter((r) => r.method + " " + r.path === endpoint),
      ).toHaveLength(1);
    },
  );

  it.each([
    { name: "error.json", body: error },
    {
      name: "error.json",
      body: '{"error":"server_error","error_uri":"https://invalid.example/error"}',
    },
    { name: "error.txt", body: "503 Service\r\nUnavailable" },
    { name: "error.txt", body: "Bad\u00a0Gateway" },
    {
      name: "error.txt",
      body: Uint8Array.from(
        Buffer.from("\uFEFFService\r\nunavailable", "utf16le"),
      ),
    },
    { name: "error.htm", body: "<p>Bad</p><p>Gateway</p>" },
    { name: "error.htm", body: "<div>Service<br>unavailable</div>" },
    {
      name: "error.doc",
      body: `<html data-padding="${lateNamespace}" xmlns:w="urn:schemas-microsoft-com:office:word"><body><p>Bad</p><p>Gateway</p></body></html>`,
    },
    {
      name: "error.xls",
      body: `<Workbook data-padding="${lateNamespace}" xmlns="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet></Workbook>`,
    },
  ] satisfies Partial<FixtureFile>[])(
    "rejects formatted/described errors in $name and continues",
    async (f) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc", files: [{ id: "bad", ...f }] }, next],
      });
      expect(result.report?.results.map((r) => r.status)).toEqual([
        "DOWNLOAD_INCOMPLETE",
        "READ_MARKED",
      ]);
      expect(result.report?.results[0]?.files[0]?.error).toBeTruthy();
      expect(result.downloads.map((f) => f.name)).toEqual(["next.txt"]);
      expect(
        result.requests
          .filter((r) => r.method !== "GET")
          .every((r) => r.path.includes("next-task")),
      ).toBe(true);
    },
  );

  it.each([
    { name: "expired.txt", body: "Session\r\nexpired" },
    {
      name: "expired.txt",
      body: Uint8Array.from(
        Buffer.from("\uFEFFAuthentication\t\trequired", "utf16le").swap16(),
      ),
    },
  ] satisfies Partial<FixtureFile>[])(
    "halts on formatted authentication loss in $name",
    async (f) => {
      const result = await runEngine({
        tasks: [
          { taskType: "ExamineDoc", files: [{ id: "auth", ...f }] },
          next,
        ],
      });
      expect(result.report?.summary.haltedOnTask).toBeTruthy();
      expect(result.downloads).toEqual([]);
      expect(result.requests.some((r) => r.path.includes("next-task"))).toBe(
        false,
      );
    },
  );

  it.each([
    {
      name: "word-html.doc",
      body: '<!doctype html><html xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"></head><body><p>Ərizə&nbsp;mətni<br>İkinci sətir</p></body></html>',
      contentType: "application/msword",
    },
    {
      name: "letter.doc",
      body: `<html data-padding="${lateNamespace}" xmlns:w="urn:schemas-microsoft-com:office:word"><body><p>Letter</p></body></html>`,
      contentType: "application/msword",
    },
    {
      name: "book.xls",
      body: `<Workbook data-padding="${lateNamespace}" xmlns="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet/></Workbook>`,
      contentType: "application/vnd.ms-excel",
    },
    {
      name: "letter.xml",
      body: `<html data-padding="${lateNamespace}" xmlns="http://www.w3.org/1999/xhtml"><body><p>Letter</p></body></html>`,
      contentType: "text/html",
    },
  ])(
    "preserves $name bytes with HTML syntax or a namespace after the prefix",
    async (f) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc", files: [{ id: "good", ...f }] }],
      });
      expect(
        result.report?.results[0]?.status,
        result.report?.results[0]?.error ?? "",
      ).toBe("READ_MARKED");
      expect(result.report?.results[0]?.files[0]?.sha256).toBe(
        createHash("sha256").update(f.body).digest("hex"),
      );
      expect(result.downloads.map((f) => f.name)).toEqual([f.name]);
    },
  );

  it.each([
    {
      name: "document.json",
      body: '{"error":"invalid_token","error_description":"Example","description":"Documented response"}',
    },
    {
      name: "document.json",
      body: '{"error_description":"A description is document data"}',
    },
    {
      name: "document.htm",
      body: "<p>Bad</p><p>Gateway is an example response.</p>",
    },
    { name: "document.txt", body: "An example: Session\r\nexpired" },
  ])("retains ordinary document fields and prose in $name", async (f) => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc", files: [{ id: "good", ...f }] }],
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    expect(result.report?.results[0]?.files[0]?.sha256).toBe(
      createHash("sha256").update(f.body).digest("hex"),
    );
  });
});
