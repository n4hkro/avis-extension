import { describe, expect, it } from "vitest";
import {
  type FixtureResponse,
  runEngine,
  tokenFixture,
} from "./helpers/engine-harness";

const status = "/api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo";
const actions = "/api/karg/public/v1/examineDoc/task-1/actions";
const attachments =
  "/api/karg/public/v1/incoming/documents/document-1/attachmentFiles";
const read = "/api/karg/public/v1/incoming/tasks/exec/task-1/markAsRead";
const currentKey = "ExamineDoc#document-1#task-1#NEW";
const staleKey = "ExamineDoc#stale-document#stale-task#NEW";
const later = { taskType: "ExamineDoc", taskId: "later-task" };

describe("captured table identity contract", () => {
  it.each(["props", "fiber", "child"])(
    "uses the current DOM row instead of its stale React %s key",
    async (kind) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc" }],
        preparePage(window) {
          const row = window.document.querySelector("tr")!;
          if (kind === "props")
            Object.assign(row, {
              __reactProps$old: { "data-row-key": staleKey },
            });
          if (kind === "fiber")
            Object.assign(row, {
              __reactFiber$old: { memoizedProps: { recordKey: staleKey } },
            });
          if (kind === "child") {
            const cell = row.querySelector("td")!;
            cell.setAttribute("data-testid", "row-stale");
            Object.assign(cell, {
              __reactProps$old: { recordKey: staleKey },
            });
          }
        },
      });
      expect(result.report?.summary.outcome).toBe("success");
      expect(result.report?.results.map((task) => task.taskId)).toEqual([
        "task-1",
      ]);
      expect(
        result.requests.some((request) => /stale/.test(request.path)),
      ).toBe(false);
    },
  );

  it("does not overwrite the current document with a stale key for the same task", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      preparePage(window) {
        Object.assign(window.document.querySelector("tr")!, {
          __reactProps$old: {
            "data-row-key": "ExamineDoc#stale-document#task-1#NEW",
          },
        });
      },
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    expect(result.downloads).toHaveLength(1);
    expect(result.requests.some((request) => /stale/.test(request.path))).toBe(
      false,
    );
  });

  it("uses the nearest committed fiber key before an ancestor's different row", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc", keySource: "react-fiber" }],
      preparePage(window) {
        Object.assign(window.document.querySelector("tr")!, {
          __reactFiber$fixture: {
            memoizedProps: { recordKey: currentKey },
            return: { memoizedProps: { recordKey: staleKey } },
          },
        });
      },
    });
    expect(result.report?.summary.outcome).toBe("success");
    expect(result.requests.some((request) => /stale/.test(request.path))).toBe(
      false,
    );
  });

  it("uses current host props before older fiber metadata", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc", keySource: "react-props" }],
      preparePage(window) {
        Object.assign(window.document.querySelector("tr")!, {
          __reactFiber$old: { memoizedProps: { recordKey: staleKey } },
        });
      },
    });
    expect(result.report?.summary.outcome).toBe("success");
    expect(result.requests.some((request) => /stale/.test(request.path))).toBe(
      false,
    );
  });

  it("keeps a stale child key from introducing a second task under a React row", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc", keySource: "react-props" }],
      preparePage(window) {
        const cell = window.document.querySelector("td")!;
        cell.setAttribute("data-testid", "row-stale-child");
        Object.assign(cell, {
          __reactProps$old: { recordKey: staleKey },
        });
      },
    });
    expect(result.report?.summary.outcome).toBe("success");
    expect(result.requests.some((request) => /stale/.test(request.path))).toBe(
      false,
    );
  });

  it("rejects ambiguous React identities before issuing any portal request", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc", keySource: "react-props" }],
      preparePage(window) {
        Object.assign(window.document.querySelector("tr")!, {
          __reactProps$fixture: {
            "data-row-key": currentKey,
            recordKey: staleKey,
          },
        });
      },
    });
    expect(result.launch?.started).toBe(false);
    expect(result.state?.error).toContain("sətir");
    expect(result.requests).toEqual([]);
  });

  it("rejects duplicate rows assigning different documents to one module task", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc", duplicateRows: 1 }],
      preparePage(window) {
        window.document
          .querySelectorAll("tr")[1]!
          .setAttribute("data-row-key", "ExamineDoc#other-document#task-1#NEW");
      },
    });
    expect(result.launch?.started).toBe(false);
    expect(result.requests).toEqual([]);
  });

  it("keeps equal numeric task IDs in separate document modules", async () => {
    const result = await runEngine({
      tasks: [
        { taskType: "ExamineDoc", taskId: "123", documentId: "incoming" },
        { taskType: "IntDocExamine", taskId: "123", documentId: "internal" },
        { taskType: "OutDocExamine", taskId: "123", documentId: "outgoing" },
      ],
    });
    expect(result.report?.results.map((task) => task.taskType)).toEqual([
      "ExamineDoc",
      "IntDocExamine",
      "OutDocExamine",
    ]);
    expect(result.report?.summary.readMarkedTotal).toBe(3);
    expect(result.downloads).toHaveLength(3);
  });
});

describe("complete portal response bodies", () => {
  it.each([
    { path: status, json: { downloaded: false, isRead: false } },
    { path: actions, json: { examine: true } },
    { path: attachments, json: { attachmentFiles: [] } },
  ])("rejects a mismatched JSON Content-Length at $path", async (reply) => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }, later],
      responses: {
        ["GET " + reply.path]: [
          { json: reply.json, headers: { "content-length": "10000" } },
        ],
      },
    });
    expect(result.report?.results[0]?.status).toBe("TASK_ERROR");
    expect(result.report?.results[0]?.error).toContain("Content-Length");
    expect(result.requests.some((request) => request.method !== "GET")).toBe(
      false,
    );
    expect(
      result.requests.some((request) => /later-task/.test(request.path)),
    ).toBe(false);
  });

  it.each<FixtureResponse>([
    { status: 206, json: {} },
    { json: {}, headers: { "content-range": "bytes 0-1/100" } },
    { json: {}, headers: { "content-length": "100" } },
  ])(
    "rejects an incomplete mutation reply without retrying it: %j",
    async (reply) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc" }, later],
        responses: { ["POST " + read]: [reply] },
      });
      expect(result.report?.results[0]?.status).toBe("TASK_ERROR");
      expect(result.report?.summary.readMarkedTotal).toBe(0);
      expect(
        result.requests.filter((request) => request.path === read),
      ).toHaveLength(1);
      expect(
        result.requests.some((request) => /later-task/.test(request.path)),
      ).toBe(false);
    },
  );

  it.each(["APPLICATION/JSON; charset=utf-8", "application/problem+json"])(
    "accepts a complete JSON media type %s",
    async (contentType) => {
      const json = { downloaded: false, isRead: false };
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc" }],
        responses: {
          ["GET " + status]: [
            {
              json,
              contentType,
              headers: {
                "content-length": String(JSON.stringify(json).length),
              },
            },
          ],
        },
      });
      expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    },
  );

  it("compares UTF-8 byte length rather than string length", async () => {
    const json = { downloaded: false, isRead: false, heading: "Əlavə sənəd" };
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      responses: {
        ["GET " + status]: [
          {
            json,
            headers: {
              "content-length": String(Buffer.byteLength(JSON.stringify(json))),
            },
          },
        ],
      },
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
  });

  it("uses decoded JSON bytes when HTTP Content-Encoding is present", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      responses: {
        ["GET " + status]: [
          {
            json: { downloaded: false, isRead: false },
            headers: { "content-length": "3", "content-encoding": "gzip" },
          },
        ],
      },
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
  });

  it.each([
    "application/jsonp",
    "text/plain; note=application/json",
    "text/html; note=application/problem+json",
  ])(
    "rejects a non-JSON media type containing JSON text: %s",
    async (contentType) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc" }, later],
        responses: {
          ["GET " + actions]: [{ json: { examine: true }, contentType }],
        },
      });
      expect(result.report?.results[0]?.status).toBe("TASK_ERROR");
      expect(result.requests.some((request) => request.method !== "GET")).toBe(
        false,
      );
    },
  );

  it("rechecks login continuity after reading an asynchronous JSON body", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      preparePage(window) {
        const originalFetch = window.fetch;
        window.fetch = async (input, options) => {
          const response = await originalFetch(input, options);
          if (new URL(String(input)).pathname !== status) return response;
          return new Response(
            new ReadableStream<Uint8Array>(
              {
                pull(controller) {
                  window.localStorage.setItem(
                    "aztax-jwt",
                    tokenFixture({ sessionId: "new-login" }),
                  );
                  controller.enqueue(
                    new TextEncoder().encode(
                      JSON.stringify({ downloaded: true, isRead: true }),
                    ),
                  );
                  controller.close();
                },
              },
              { highWaterMark: 0 },
            ),
            { headers: response.headers },
          );
        };
      },
    });
    expect(result.report?.results[0]?.status).toBe("TASK_ERROR");
    expect(result.report?.results[0]?.error).toContain("sessiyası dəyişdi");
    expect(result.report?.summary.skippedAlreadyRead).toBe(0);
    expect(result.requests).toHaveLength(1);
    expect(result.downloads).toEqual([]);
  });

  it.each([
    { applicationErrorCode: "DOCUMENT_LOOK_PERMISSION" },
    {
      validationExceptions: [
        { group: "document", exceptions: [{ code: "denied" }] },
      ],
    },
  ])(
    "rejects source-defined business error fields without a generic error wrapper: %j",
    async (json) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc" }, later],
        responses: { ["POST " + read]: [{ json }] },
      });
      expect(result.report?.results[0]?.status).toBe("TASK_ERROR");
      expect(result.report?.results[0]?.error).toContain(
        "server əməliyyat üçün xəta",
      );
      expect(
        result.requests.filter((request) => request.path === read),
      ).toHaveLength(1);
      expect(
        result.requests.some((request) => /later-task/.test(request.path)),
      ).toBe(false);
    },
  );
});
