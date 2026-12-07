import { describe, expect, it } from "vitest";
import { type FixtureFile, runEngine } from "./helpers/engine-harness";

const taskTypes = [
  "AdminDocReview",
  "ExamineDoc",
  "IntDocExamine",
  "OutDocExamine",
];
const firstStatus =
  "GET /api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo";
const firstRead =
  "POST /api/karg/public/v1/incoming/tasks/exec/task-1/markAsRead";
const authResponses = [
  { label: "plain", contentType: "text/plain", body: "Session expired" },
  {
    label: "XML",
    contentType: "application/xml",
    body: '<e:Error xmlns:e="urn:storage"><e:Code>401</e:Code><e:Message>Unauthorized</e:Message></e:Error>',
  },
  {
    label: "HTML heading",
    contentType: "text/html",
    body: "<h1>HTTP Error 401 - Unauthorized</h1>",
  },
  {
    label: "HTML body",
    contentType: "text/html",
    body: "<html><body><p>Session expired</p></body></html>",
  },
  {
    label: "nested JSON",
    contentType: "application/json",
    body: '{"error":{"status":401,"message":"Unauthorized"}}',
  },
  {
    label: "JSON errors array",
    contentType: "application/json",
    body: '{"errors":[{"status":401,"message":"Unauthorized"}]}',
  },
];

describe("independent attachment and session re-audit", () => {
  it.each(authResponses)(
    "halts the queue for a $label rejection in portal status",
    async (response) => {
      const result = await runEngine({
        tasks: [
          { taskType: "ExamineDoc" },
          { taskType: "ExamineDoc", taskId: "next-task" },
        ],
        responses: { [firstStatus]: [response] },
      });
      expect(result.report?.summary.haltedOnTask).toBeTruthy();
      expect(result.requests.some((r) => r.path.includes("next-task"))).toBe(
        false,
      );
      expect(result.downloads).toEqual([]);
    },
  );

  it.each([firstStatus, firstRead])(
    "halts when HTTP 403 explicitly reports lost authentication at %s",
    async (endpoint) => {
      const result = await runEngine({
        tasks: [
          { taskType: "ExamineDoc" },
          { taskType: "ExamineDoc", taskId: "next-task" },
        ],
        responses: {
          [endpoint]: [
            {
              status: 403,
              contentType: "application/json",
              body: '{"error":"invalid_token"}',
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

  it("does not mistake an ordinary HTTP 403 permission failure for logout", async () => {
    const result = await runEngine({
      tasks: [
        { taskType: "ExamineDoc" },
        { taskType: "ExamineDoc", taskId: "next-task" },
      ],
      responses: {
        [firstStatus]: [
          { status: 403, contentType: "text/plain", body: "Forbidden" },
        ],
      },
    });
    expect(result.report?.summary.haltedOnTask).toBeNull();
    expect(result.report?.results[1]?.status).toBe("READ_MARKED");
  });

  it.each([
    '{"errors":[{"status":503,"message":"Service unavailable"},{"status":401,"message":"Unauthorized"}]}',
    '{"error":"invalid_token"}',
  ])(
    "finds session loss throughout a JSON error envelope: %s",
    async (body) => {
      const result = await runEngine({
        tasks: [
          {
            taskType: "ExamineDoc",
            files: [{ id: "lost", name: "response.json", body }],
          },
          { taskType: "ExamineDoc", taskId: "next-task" },
        ],
      });
      expect(result.report?.summary.haltedOnTask).toBeTruthy();
      expect(result.downloads).toEqual([]);
      expect(result.requests.some((r) => r.path.includes("next-task"))).toBe(
        false,
      );
    },
  );

  it.each(authResponses)(
    "halts after an unconfirmed read operation returns a $label rejection",
    async (response) => {
      const result = await runEngine({
        tasks: [
          { taskType: "ExamineDoc" },
          { taskType: "ExamineDoc", taskId: "next-task" },
        ],
        responses: { [firstRead]: [response] },
      });
      expect(result.report?.summary.haltedOnTask).toBeTruthy();
      expect(result.report?.summary.readMarkedTotal).toBe(0);
      expect(result.requests.some((r) => r.path.includes("next-task"))).toBe(
        false,
      );
      expect(result.requests.filter((r) => r.method === "POST")).toHaveLength(
        1,
      );
    },
  );

  it.each(taskTypes)(
    "%s halts for an XML session rejection masquerading as an attachment",
    async (taskType) => {
      const result = await runEngine({
        tasks: [
          {
            taskType,
            files: [
              { id: "expired", name: "letter.xml", ...authResponses[1]! },
            ],
          },
          { taskType: "ExamineDoc", taskId: "next-task" },
        ],
      });
      expect(result.report?.summary.haltedOnTask).toBeTruthy();
      expect(result.requests.some((r) => r.path.includes("next-task"))).toBe(
        false,
      );
      expect(result.downloads).toEqual([]);
    },
  );

  it.each([
    {
      name: "error.json",
      contentType: "application/json",
      body: '{"error":{"status":503,"message":"Service unavailable"}}',
    },
    {
      name: "failed.json",
      contentType: "application/json",
      body: '{"success":false,"error":{"message":"Missing document"}}',
    },
    {
      name: "failed.htm",
      contentType: "text/html",
      body: "<html><body><p>Bad Gateway</p></body></html>",
    },
    {
      name: "reply.bin",
      contentType: "application/octet-stream",
      body: " ".repeat(9000) + "Service unavailable",
    },
  ] satisfies Partial<FixtureFile>[])(
    "rejects $name server error bytes and continues after the failed notice",
    async (file) => {
      const result = await runEngine({
        tasks: [
          { taskType: "ExamineDoc", files: [{ id: "bad", ...file }] },
          {
            taskType: "ExamineDoc",
            taskId: "next-task",
            files: [{ id: "next-file", name: "next.pdf" }],
          },
        ],
      });
      expect(result.report?.results[0]?.status).toBe("DOWNLOAD_INCOMPLETE");
      expect(result.report?.results[0]?.error).toBeTruthy();
      expect(result.report?.results[1]?.status).toBe("READ_MARKED");
      expect(result.downloads.map((f) => f.name)).toEqual(["next.pdf"]);
      expect(
        result.requests
          .filter((r) => r.method !== "GET")
          .every((r) => r.path.includes("next-task")),
      ).toBe(true);
    },
  );

  it.each([
    '{"error":{"status":503,"message":"Service unavailable"},"description":"Documented server response"}',
    '{"errors":[{"line":1,"message":"Example"}]}',
    '{"payload":{"error":{"status":401,"message":"Unauthorized"}}}',
  ])("preserves ordinary JSON document fields: %s", async (body) => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [{ id: "document", name: "example.json", body }],
        },
      ],
    });
    expect(result.report?.summary.readMarkedTotal).toBe(1);
    expect(result.downloads).toHaveLength(1);
  });

  it.each([
    {
      name: "report.xml",
      body: "<record><Code>401</Code><Message>Unauthorized</Message></record>",
    },
    {
      name: "report.bin",
      body:
        "Service unavailable" + " ".repeat(10000) + " is a response example.",
    },
  ])(
    "does not turn document content in $name into a session/error response",
    async (file) => {
      const result = await runEngine({
        tasks: [
          { taskType: "ExamineDoc", files: [{ id: "example", ...file }] },
        ],
      });
      expect(result.report?.summary.readMarkedTotal).toBe(1);
    },
  );
});
