import { describe, expect, it } from "vitest";
import { runEngine } from "./helpers/engine-harness";

const status = "/api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo";
const actions = "/api/karg/public/v1/examineDoc/task-1/actions";
const attachments =
  "/api/karg/public/v1/incoming/documents/document-1/attachmentFiles";
const read = "/api/karg/public/v1/incoming/tasks/exec/task-1/markAsRead";
const later = { taskType: "IntDocExamine", taskId: "later-task" };

function expectNoRead(result: Awaited<ReturnType<typeof runEngine>>) {
  expect(result.report?.summary.outcome).toBe("error");
  expect(result.requests.some((request) => request.method !== "GET")).toBe(
    false,
  );
  expect(
    result.requests.some((request) => request.path.includes("later-task")),
  ).toBe(false);
}

describe("task row owns descendant DOM identities", () => {
  it.each(["dom", "react-props", "react-fiber"] as const)(
    "uses the %s row key when a child carries a stale DOM task key",
    async (keySource) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc", keySource }],
        preparePage(window) {
          const child = window.document.createElement("span");
          child.setAttribute(
            "data-row-key",
            "ExamineDoc#stale-document#stale-task#NEW",
          );
          window.document.querySelector("td")!.append(child);
        },
      });
      expect(result.report?.results.map((task) => task.taskId)).toEqual([
        "task-1",
      ]);
      expect(result.report?.summary.outcome).toBe("success");
      expect(
        result.requests.some((request) => /stale/.test(request.path)),
      ).toBe(false);
    },
  );

  it("retains row ownership beyond five nested DOM ancestors", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      preparePage(window) {
        const cell = window.document.querySelector("td")!;
        let parent: Element = cell;
        for (let index = 0; index < 8; index++) {
          const child = window.document.createElement("div");
          parent.append(child);
          parent = child;
        }
        parent.setAttribute(
          "data-row-key",
          "ExamineDoc#stale-document#stale-task#NEW",
        );
      },
    });
    expect(result.report?.summary.outcome).toBe("success");
    expect(result.requests.some((request) => /stale/.test(request.path))).toBe(
      false,
    );
  });
});

describe("unambiguous portal JSON", () => {
  it.each([
    {
      name: "status flag",
      path: status,
      body: '{"downloaded":true,"isRead":true,"isRead":false}',
    },
    {
      name: "action permission",
      path: actions,
      body: '{"examine":false,"examine":true}',
    },
    {
      name: "attachment privacy",
      path: attachments,
      body: '{"attachmentFiles":[{"fileId":"file-1","name":"notice.pdf","confidential":true,"confidential":false}]}',
    },
    {
      name: "escaped attachment privacy key",
      path: attachments,
      body: '{"attachmentFiles":[{"fileId":"file-1","name":"notice.pdf","confidential":true,"confi\\u0064ential":false}]}',
    },
    {
      name: "nested task identity",
      path: status,
      body: '{"downloaded":false,"isRead":false,"task":{"taskNumber":"wrong","taskNumber":"task-1"}}',
    },
  ])("rejects duplicate $name fields", async ({ path, body }) => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }, later],
      responses: {
        ["GET " + path]: [{ body, contentType: "application/json" }],
      },
    });
    expectNoRead(result);
    expect(result.report?.results[0]?.error).toContain("təkrarlanan");
    if (path !== actions) expect(result.downloads).toEqual([]);
  });

  it("does not accept a mutation whose duplicate key hides a business error", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }, later],
      responses: {
        ["POST " + read]: [
          {
            body: '{"error":"denied","error":false}',
            contentType: "application/json",
          },
        ],
      },
    });
    expect(result.report?.results[0]?.status).toBe("TASK_ERROR");
    expect(result.report?.results[0]?.error).toContain("təkrarlanan");
    expect(result.report?.summary.readMarkedTotal).toBe(0);
    expect(
      result.requests.filter((request) => request.path === read),
    ).toHaveLength(1);
    expect(
      result.requests.some((request) => request.path.includes("later-task")),
    ).toBe(false);
  });

  it("allows repeated field names in separate objects and delimiters in strings", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      responses: {
        ["GET " + status]: [
          {
            json: {
              downloaded: false,
              isRead: false,
              task: { taskNumber: "task-1" },
              extra: { taskNumber: "other", text: '\\"},:{[ test' },
              items: [{ key: "one" }, { key: "two" }],
            },
          },
        ],
      },
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
  });

  it.each([false, true])(
    "handles an 8 MiB string without regex stack overflow (duplicate=%s)",
    async (duplicate) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc" }],
        responses: {
          ["GET " + status]: [
            {
              body:
                '{"downloaded":false,"isRead":false,"details":"' +
                "x".repeat(8 * 1024 * 1024) +
                '"' +
                (duplicate ? ',"isRead":true}' : "}"),
              contentType: "application/json",
            },
          ],
        },
      });
      if (duplicate) {
        expect(result.report?.results[0]?.error).toContain("təkrarlanan");
        expectNoRead(result);
      } else {
        expect(result.report?.results[0]?.status).toBe("READ_MARKED");
      }
    },
  );
});

describe("file bytes cannot masquerade as a successful download", () => {
  it.each([
    {
      name: "HTML login with generic MIME",
      body: "\uFEFF \n<!DOCTYPE html><html><body>Login</body></html>",
      contentType: "application/octet-stream",
    },
    {
      name: "XHTML login",
      body: '<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><body>Login</body></html>',
      contentType: "application/xhtml+xml",
    },
    {
      name: "JSON error with generic MIME",
      body: '{"error":"file unavailable"}',
      contentType: "application/octet-stream",
    },
    {
      name: "source-defined JSON error with text MIME",
      body: '{"applicationErrorCode":"DOCUMENT_LOOK_PERMISSION"}',
      contentType: "text/plain",
    },
    {
      name: "JSON array of errors",
      body: '[{"errors":["denied"]}]',
      contentType: "application/octet-stream",
    },
  ])(
    "rejects $name before saving or marking read",
    async ({ body, contentType }) => {
      const result = await runEngine({
        tasks: [
          {
            taskType: "ExamineDoc",
            files: [{ id: "file-1", name: "document.bin", body, contentType }],
          },
          later,
        ],
      });
      expectNoRead(result);
      expect(result.downloads).toEqual([]);
      expect(result.report?.results[0]?.status).toBe("DOWNLOAD_INCOMPLETE");
    },
  );

  it.each([
    '{"document":"ordinary JSON attachment","items":[1,2]}',
    "A text attachment mentioning <html> inside a sentence.",
  ])("retains ordinary unverified text/binary support: %s", async (body) => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [{ id: "file-1", name: "document.bin", body }],
        },
      ],
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    expect(result.report?.results[0]?.files[0]?.verification?.valid).toBeNull();
  });
});

describe("download names work on the host filesystem", () => {
  it.each(["CON.pdf", "nul.PDF", "LPT9.pdf", "COM1.pdf", "COM¹.pdf"])(
    "makes reserved device name %s usable while retaining the original name",
    async (name) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc", files: [{ id: "file-1", name }] }],
      });
      expect(result.downloads[0]?.name).toBe("_" + name);
      expect(result.report?.results[0]?.files[0]?.originalFileName).toBe(name);
      expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    },
  );

  it.each(["ə".repeat(200), "📄".repeat(100)])(
    "bounds a Unicode filename in bytes without splitting a character",
    async (base) => {
      const name = base + ".pdf";
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc", files: [{ id: "file-1", name }] }],
      });
      const saved = result.downloads[0]!.name;
      expect(Buffer.byteLength(saved)).toBeLessThanOrEqual(240);
      expect(saved.endsWith(".pdf")).toBe(true);
      expect(new TextDecoder().decode(new TextEncoder().encode(saved))).toBe(
        saved,
      );
      expect(result.report?.results[0]?.files[0]?.originalFileName).toBe(name);
    },
  );
});
