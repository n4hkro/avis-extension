import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { runEngine } from "./helpers/engine-harness";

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
const xhtml = (heading: string, body: string) =>
  `<x:html xmlns:x="http://www.w3.org/1999/xhtml"><x:head><x:title>${heading}</x:title></x:head><x:body>${body}</x:body></x:html>`;

describe("scalar error envelopes and namespaced XHTML", () => {
  it.each([
    { name: "reply.json", body: '{"errors":"Bad Gateway"}' },
    {
      name: "false-namespace.xml",
      body: '<record><!-- xmlns="http://www.w3.org/1999/xhtml" --><value>Not XHTML</value></record>',
      contentType: "text/html",
    },
    {
      name: "reply.xhtml",
      body: xhtml(
        "503 Service Unavailable",
        "<x:p>Proxy failure. Try again later.</x:p>",
      ),
    },
    {
      name: "reply.xml",
      body: xhtml(
        "502 Bad Gateway",
        "<x:p>Proxy failure. Try again later.</x:p>",
      ),
    },
    {
      name: "reply.xhtml",
      body: xhtml("", "<x:p>Bad</x:p><x:p>Gateway</x:p>"),
    },
    {
      name: "fragment.xhtml",
      body: '<x:h1 xmlns:x="http://www.w3.org/1999/xhtml">503 Service Unavailable</x:h1>',
    },
    {
      name: "encoded.xhtml",
      body: Uint8Array.from(
        Buffer.from(
          "\uFEFF<!--" +
            "x".repeat(10000) +
            "-->" +
            xhtml("502 Bad Gateway", "<x:p>Proxy response.</x:p>"),
          "utf16le",
        ).swap16(),
      ),
    },
  ])(
    "rejects $name error responses and retains later attachments",
    async (f) => {
      const result = await runEngine({
        tasks: [
          {
            taskType: "ExamineDoc",
            files: [
              { id: "bad", ...f },
              { id: "kept", name: "kept.csv", body: "item,amount\nA,1\n" },
            ],
          },
          next,
        ],
      });
      expect(result.report?.results.map((r) => r.status)).toEqual([
        "DOWNLOAD_INCOMPLETE",
        "READ_MARKED",
      ]);
      expect(result.report?.results[0]?.files[0]?.error).toBeTruthy();
      expect(result.downloads.map((f) => f.name)).toEqual([
        "kept.csv",
        "next.txt",
      ]);
      expect(
        result.requests
          .filter((r) => r.method !== "GET")
          .every((r) => r.path.includes("next-task")),
      ).toBe(true);
    },
  );

  for (const taskType of types) {
    it.each([
      { name: "reply.json", body: '{"errors":"invalid_token"}' },
      {
        name: "reply.xhtml",
        body: xhtml("Sign in", "<x:p>Please authenticate to continue.</x:p>"),
      },
      {
        name: "reply.xhtml",
        body: xhtml("Portal", '<x:form><x:input type="password"/></x:form>'),
      },
      {
        name: "fragment.xhtml",
        body: '<x:form xmlns:x="http://www.w3.org/1999/xhtml"><x:input type="password"/></x:form>',
      },
    ])(
      `${taskType} halts for explicit authentication loss in $name`,
      async (f) => {
        const result = await runEngine({
          tasks: [
            {
              taskType,
              files: [
                { id: "lost", ...f },
                { id: "untouched", name: "later.txt", body: "Later document" },
              ],
            },
            next,
          ],
        });
        expect(result.report?.summary.haltedOnTask).toBeTruthy();
        expect(result.downloads).toEqual([]);
        expect(
          result.requests.some((r) => /next-task|untouched/.test(r.path)),
        ).toBe(false);
        expect(result.requests.every((r) => r.method === "GET")).toBe(true);
      },
    );
  }

  for (const endpoint of [
    "GET /api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo",
    "POST /api/karg/public/v1/incoming/tasks/exec/task-1/markAsRead",
  ]) {
    it.each([
      { contentType: "application/json", body: '{"errors":"invalid_token"}' },
      {
        contentType: "application/xhtml+xml",
        body: xhtml("Sign in", "<x:p>Please authenticate.</x:p>"),
      },
    ])(
      `halts on authentication at ${endpoint} ($contentType)`,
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
    { name: "letter.xhtml", body: xhtml("Ərizə", "<x:p>Sənəd mətni</x:p>") },
    { name: "letter.xml", body: xhtml("Ərizə", "<x:p>Sənəd mətni</x:p>") },
    ...["text/html", "application/xhtml+xml"].map((contentType) => ({
      name: "prefixed.xml",
      body: xhtml("Ərizə", "<x:p>Sənəd mətni</x:p>"),
      contentType,
    })),
    {
      name: "fragment.xhtml",
      body: '<x:p xmlns:x="http://www.w3.org/1999/xhtml">Ərizə mətni</x:p>',
    },
    {
      name: "foreign-fields.xhtml",
      body: xhtml(
        "Ərizə",
        '<r:record xmlns:r="urn:records"><r:title>Sign in</r:title><r:form><r:input type="password"/></r:form><r:description>Documented interface</r:description></r:record>',
      ),
    },
    {
      name: "example.json",
      body: '{"errors":"invalid_token","description":"Documented example"}',
    },
    { name: "example.json", body: '{"errors":"an ordinary recorded value"}' },
    {
      name: "example.xml",
      body: '<r:record xmlns:r="urn:records"><r:title>Sign in</r:title><r:form><r:input type="password"/></r:form></r:record>',
    },
  ])("preserves document bytes in $name", async (f) => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc", files: [{ id: "good", ...f }] }],
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    expect(result.report?.results[0]?.files[0]?.sha256).toBe(
      createHash("sha256").update(f.body).digest("hex"),
    );
  });
});
