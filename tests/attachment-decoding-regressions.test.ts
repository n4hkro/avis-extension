import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { type FixtureFile, runEngine } from "./helpers/engine-harness";

const next = {
  taskType: "ExamineDoc",
  taskId: "next-task",
  files: [{ id: "next-file", name: "next.txt", body: "Next document" }],
};
const status =
  "GET /api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo";
const read = "POST /api/karg/public/v1/incoming/tasks/exec/task-1/markAsRead";
const utf16 = (text: string, bigEndian = false) => {
  const bytes = Buffer.from(text, "utf16le");
  return Uint8Array.from(bigEndian ? bytes.swap16() : bytes);
};

describe("attachment decoding and error boundaries", () => {
  it.each([
    {
      name: "reply.bin",
      body: "Proxy response: <h1>503 Service Unavailable</h1>",
    },
    { name: "reply.json", body: '"Bad Gateway"' },
    { name: "reply.bin", body: '"Service unavailable"' },
    { name: "reply.json", body: '{"errors":[["Bad Gateway"]]}' },
    { name: "reply.htm", body: "<app-root><p>Bad Gateway</p></app-root>" },
  ])("rejects $name server failures and continues", async (file) => {
    const result = await runEngine({
      tasks: [
        { taskType: "ExamineDoc", files: [{ id: "bad", ...file }] },
        next,
      ],
    });
    expect(result.report?.results.map((t) => t.status)).toEqual([
      "DOWNLOAD_INCOMPLETE",
      "READ_MARKED",
    ]);
    expect(result.report?.results[0]?.files[0]?.error).toBeTruthy();
    expect(result.downloads.map((d) => d.name)).toEqual(["next.txt"]);
    expect(
      result.requests
        .filter((r) => r.method !== "GET")
        .every((r) => r.path.includes("next-task")),
    ).toBe(true);
  });

  it.each(["AdminDocReview", "ExamineDoc", "IntDocExamine", "OutDocExamine"])(
    "%s halts on JSON string authentication loss before any later attachment",
    async (taskType) => {
      const result = await runEngine({
        tasks: [
          {
            taskType,
            files: [
              { id: "auth", name: "reply.json", body: '"Session expired"' },
              {
                id: "untouched",
                name: "untouched.txt",
                body: "Untouched document",
              },
            ],
          },
          next,
        ],
      });
      expect(result.report?.summary.haltedOnTask).toBeTruthy();
      expect(result.report?.summary.readMarkedTotal).toBe(0);
      expect(
        result.requests.some((r) => /next-task|untouched/.test(r.path)),
      ).toBe(false);
      expect(result.downloads).toEqual([]);
      expect(result.requests.every((r) => r.method === "GET")).toBe(true);
    },
  );

  it.each([
    { name: "reply.bin", body: "Proxy response: <h1>Unauthorized</h1>" },
    { name: "reply.htm", body: "<app-root><p>Session expired</p></app-root>" },
    { name: "reply.json", body: '{"errors":[["invalid_token"]]}' },
    {
      name: "reply.txt",
      body: utf16("Session expired"),
      contentType: "text/plain; charset=utf-8",
    },
    {
      name: "reply.htm",
      body: utf16("<h1>Sign in</h1>", true),
      contentType: "text/html; charset=utf-8",
    },
  ] satisfies Partial<FixtureFile>[])(
    "halts for concealed authentication in $name",
    async (file) => {
      const result = await runEngine({
        tasks: [
          { taskType: "ExamineDoc", files: [{ id: "auth", ...file }] },
          next,
        ],
      });
      expect(result.report?.summary.haltedOnTask).toBeTruthy();
      expect(result.requests.some((r) => r.path.includes("next-task"))).toBe(
        false,
      );
      expect(result.downloads).toEqual([]);
    },
  );

  for (const endpoint of [status, read]) {
    it.each([false, true])(
      "halts for mislabeled BOM-less UTF-16 at " + endpoint + " (BE=%s)",
      async (be) => {
        const result = await runEngine({
          tasks: [{ taskType: "ExamineDoc" }, next],
          responses: {
            [endpoint]: [
              {
                body: utf16('{"error":"invalid_token"}', be),
                contentType: "application/json; charset=utf-8",
              },
            ],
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
    it(
      "halts for authentication inside nested error arrays at " + endpoint,
      async () => {
        const result = await runEngine({
          tasks: [{ taskType: "ExamineDoc" }, next],
          responses: {
            [endpoint]: [{ json: { errors: [["invalid_token"]] } }],
          },
        });
        expect(result.report?.summary.haltedOnTask).toBeTruthy();
        expect(result.requests.some((r) => r.path.includes("next-task"))).toBe(
          false,
        );
      },
    );
  }

  it.each([
    {
      name: "letter.htm",
      body: utf16("<h1>Ərizə</h1><p>Mətn</p>"),
      contentType: "text/html; charset=utf-8",
    },
    {
      name: "letter.htm",
      body: utf16("<h1>Ərizə</h1><p>Mətn</p>", true),
      contentType: "text/html; charset=utf-8",
    },
    {
      name: "data.json",
      body: utf16('{"mətn":"Ərizə"}'),
      contentType: "application/json; charset=utf-8",
    },
    {
      name: "data.json",
      body: utf16('{"mətn":"Ərizə"}', true),
      contentType: "application/json; charset=utf-8",
    },
    {
      name: "example.json",
      body: '"Session expired is a documented response."',
    },
    {
      name: "example.json",
      body: '{"errors":[["invalid_token"]],"description":"Example response"}',
    },
    { name: "example.json", body: '["invalid_token", "Bad Gateway"]' },
    {
      name: "example.xml",
      body: "<record><message>Session expired</message><description>Example response</description></record>",
    },
    {
      name: "example.htm",
      body: "<app-root><p>Bad Gateway is a documented response.</p></app-root>",
    },
    { name: "example.bin", body: "Prefix <p>Complete document text.</p>" },
  ] satisfies Partial<FixtureFile>[])(
    "keeps genuine $name bytes",
    async (file) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc", files: [{ id: "good", ...file }] }],
      });
      expect(result.report?.summary.readMarkedTotal).toBe(1);
      expect(result.report?.results[0]?.files[0]?.sha256).toBe(
        createHash("sha256").update(file.body).digest("hex"),
      );
    },
  );
});
