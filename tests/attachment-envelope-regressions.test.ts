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
  files: [{ id: "next", name: "next.txt", body: "A complete notice" }],
};
const status =
  "GET /api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo";
const read = "POST /api/karg/public/v1/incoming/tasks/exec/task-1/markAsRead";
const styledError =
  '<!doctype html><html><head><meta charset="utf-8"><style>p{color:red}</style></head><body><p>Bad Gateway</p></body></html>';
const styledLogin = styledError.replace("Bad Gateway", "Session expired");

describe("response envelopes cannot hide behind MIME or presentation markup", () => {
  it.each(types)(
    "%s rejects styled HTML errors and processes the following task",
    async (taskType) => {
      const result = await runEngine({
        tasks: [
          {
            taskType,
            files: [
              {
                id: "error",
                name: "letter.htm",
                body: styledError,
                contentType: "text/html",
              },
            ],
          },
          next,
        ],
      });
      expect(result.report?.results.map((t) => t.status)).toEqual([
        "DOWNLOAD_INCOMPLETE",
        "READ_MARKED",
      ]);
      expect(result.report?.results[0]?.error).toBeTruthy();
      expect(result.downloads.map((f) => f.name)).toEqual(["next.txt"]);
      expect(
        result.requests
          .filter((r) => r.method !== "GET")
          .every((r) => r.path.includes("next-task")),
      ).toBe(true);
    },
  );

  it.each([
    { name: "styled.htm", body: styledLogin, contentType: "text/html" },
    {
      name: "encoded.htm",
      body: Uint8Array.from(Buffer.from("\uFEFF" + styledLogin, "utf16le")),
      contentType: "text/html",
    },
    {
      name: "error.json",
      body: '{"errors":["invalid_token"]}',
      contentType: "application/json",
    },
    {
      name: "error.xml",
      body: '<e:Error xmlns:e="urn:storage"><e:Code>ExpiredToken</e:Code><e:Message>The supplied token is no longer valid.</e:Message></e:Error>',
      contentType: "application/xml",
    },
    {
      name: "namespaced.htm",
      body: '<html xmlns="urn:legacy-html"><head><title>Sign in</title></head><body>Login</body></html>',
      contentType: "text/html",
    },
    {
      name: "custom.htm",
      body: "<custom-document><h1>Sign in</h1></custom-document>",
      contentType: "text/html",
    },
  ] satisfies Partial<FixtureFile>[])(
    "stops for explicit authentication loss in $name",
    async (f) => {
      const result = await runEngine({
        tasks: [
          { taskType: "ExamineDoc", files: [{ id: "lost", ...f }] },
          next,
        ],
      });
      expect(result.report?.summary.haltedOnTask).toBeTruthy();
      expect(result.report?.summary.readMarkedTotal).toBe(0);
      expect(result.requests.some((r) => r.path.includes("next-task"))).toBe(
        false,
      );
      expect(result.downloads).toEqual([]);
    },
  );

  for (const endpoint of [status, read]) {
    it.each([false, true])(
      "halts for BOM-less UTF-16 authentication loss at " +
        endpoint +
        " (big endian=%s)",
      async (bigEndian) => {
        const bytes = Buffer.from('{"error":"invalid_token"}', "utf16le");
        const result = await runEngine({
          tasks: [{ taskType: "ExamineDoc" }, next],
          responses: {
            [endpoint]: [
              {
                body: Uint8Array.from(bigEndian ? bytes.swap16() : bytes),
                contentType: "application/json",
              },
            ],
          },
        });
        expect(result.report?.summary.haltedOnTask).toBeTruthy();
        expect(result.report?.summary.readMarkedTotal).toBe(0);
        expect(result.requests.some((r) => r.path.includes("next-task"))).toBe(
          false,
        );
      },
    );
    it.each([
      { body: "Session expired", contentType: "application/json" },
      {
        body: Uint8Array.from(
          Buffer.from('\uFEFF{"error":"invalid_token"}', "utf16le"),
        ),
        contentType: "application/json",
      },
      {
        body: Uint8Array.from(
          Buffer.from("\uFEFF" + styledLogin, "utf16le").swap16(),
        ),
        contentType: "text/html",
      },
      { body: '"Session expired"', contentType: "application/json" },
      {
        body: "<html><h1>Sign in</h1></html>",
        contentType: "application/json",
      },
      { body: styledLogin, contentType: "application/json" },
      {
        body: '{"error":"invalid_token"}',
        contentType: "application/json",
        status: 500,
      },
      {
        body: "<Error><Code>ExpiredToken</Code></Error>",
        contentType: "application/xml",
        status: 403,
      },
    ])(
      "halts without retry for mislabeled authentication loss at " +
        endpoint +
        " ($contentType / $status / $body)",
      async (response) => {
        const result = await runEngine({
          tasks: [{ taskType: "ExamineDoc" }, next],
          responses: { [endpoint]: [response] },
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
  }

  it.each([
    {
      name: "letter.htm",
      body: styledError.replace("Bad Gateway", "Ərizə və əlavə məlumat"),
      contentType: "text/html",
    },
    {
      name: "example.json",
      body: '{"errors":["invalid_token"],"description":"A documented example"}',
      contentType: "application/json",
    },
    {
      name: "example.xml",
      body: "<record><Code>ExpiredToken</Code><Message>Unauthorized</Message></record>",
      contentType: "application/xml",
    },
    {
      name: "headings.xml",
      body: '<record><title>Sign in</title><h1>Unauthorized</h1><form><input type="password"/></form><description>Documented interface elements</description></record>',
      contentType: "application/xml",
    },
    {
      name: "example.htm",
      body: "<style>p{color:red}</style><p>Bad Gateway is a documented response.</p>",
      contentType: "text/html",
    },
  ])("preserves real document bytes in $name", async (f) => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc", files: [{ id: "good", ...f }] }],
    });
    expect(result.report?.summary.readMarkedTotal).toBe(1);
    expect(result.report?.results[0]?.files[0]?.sha256).toBe(
      createHash("sha256").update(f.body).digest("hex"),
    );
  });

  it("keeps successful later attachments but never marks a partially failed notification read", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [
            {
              id: "bad",
              name: "failed.htm",
              body: styledError,
              contentType: "text/html",
            },
            {
              id: "good",
              name: "kept.csv",
              body: "item,amount\nA,5\n",
              contentType: "text/csv",
            },
          ],
        },
        next,
      ],
    });
    expect(result.report?.results.map((t) => t.status)).toEqual([
      "DOWNLOAD_INCOMPLETE",
      "READ_MARKED",
    ]);
    expect(result.report?.results[0]?.files.map((f) => f.status)).toEqual([
      "FILE_ERROR",
      "DOWNLOAD_COMPLETED",
    ]);
    expect(result.report?.results[0]?.error).toContain("failed.htm");
    expect(result.downloads.map((f) => f.name)).toEqual([
      "kept.csv",
      "next.txt",
    ]);
    expect(
      result.requests
        .filter((r) => r.method !== "GET")
        .every((r) => r.path.includes("next-task")),
    ).toBe(true);
  });
});
