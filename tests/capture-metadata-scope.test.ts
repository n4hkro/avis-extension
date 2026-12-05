import { describe, expect, it } from "vitest";
import { signedBdocFixture, zipFixture } from "./helpers/archive";
import { runBadges } from "./helpers/badge-harness";
import { runEngine } from "./helpers/engine-harness";

const later = { taskType: "IntDocExamine", taskId: "later-task" };
const attachmentPath =
  "/api/karg/public/v1/incoming/documents/document-1/attachmentFiles";
const genericFile = {
  id: "file-1",
  name: "document.bin",
  body: "ordinary binary",
  contentType: "application/octet-stream",
};
const modules = [
  {
    type: "AdminDocReview",
    attachments: "/api/order/public/v1/primary/document-1/attachmentFiles",
  },
  { type: "ExamineDoc", attachments: attachmentPath },
  {
    type: "IntDocExamine",
    attachments: "/api/internal/public/v1/documents/document-1/attachmentFiles",
  },
  {
    type: "OutDocExamine",
    attachments: "/api/outgoing/public/v1/documents/document-1/attachmentFiles",
  },
];

describe("captured request ID storage contract", () => {
  it("preserves the header ID as a JSON string for the portal logger on GET, PUT and POST", async () => {
    const observations: {
      method: string;
      header: string | null;
      stored: unknown;
    }[] = [];
    const result = await runEngine({
      tasks: modules.map(({ type }) => ({ taskType: type })),
      preparePage(window) {
        const originalFetch = window.fetch;
        window.fetch = (input, options) => {
          observations.push({
            method: options?.method ?? "GET",
            header: new Headers(options?.headers).get("X-Request-Id"),
            stored: JSON.parse(
              window.localStorage.getItem("X-Request-Id") ?? "null",
            ),
          });
          return originalFetch(input, options);
        };
      },
    });
    expect(result.report?.summary.outcome).toBe("success");
    expect(new Set(observations.map(({ method }) => method))).toEqual(
      new Set(["GET", "PUT", "POST"]),
    );
    expect(observations.length).toBeGreaterThan(10);
    for (const observation of observations) {
      expect(typeof observation.stored).toBe("string");
      expect(observation.stored).toBe(observation.header);
    }
  });
});

function expectHalted(result: Awaited<ReturnType<typeof runEngine>>) {
  expect(result.report?.summary.outcome).toBe("error");
  expect(result.downloads).toEqual([]);
  expect(result.requests.every((request) => request.method === "GET")).toBe(
    true,
  );
  expect(
    result.requests.some((request) => request.path.includes("later-task")),
  ).toBe(false);
}

describe("captured AttachmentFileFullDto contentType", () => {
  it.each(modules)(
    "enforces the MIME contract for $type attachments",
    async ({ type }) => {
      const result = await runEngine({
        tasks: [
          {
            taskType: type,
            files: [genericFile],
            attachments: [
              {
                fileId: "file-1",
                name: "document.bin",
                attachmentType: "MAIN_SIGN",
                contentType: "application/pdf",
              },
            ],
          },
          later,
        ],
      });
      expectHalted(result);
      expect(result.report?.results[0]?.status).toBe("DOWNLOAD_INCOMPLETE");
    },
  );

  it.each(modules)(
    "rechecks $type MIME metadata before its read mutation",
    async ({ type, attachments }) => {
      const original = {
        fileId: "file-1",
        name: "notice.pdf",
        attachmentType: "MAIN_SIGN",
      };
      const reply = (changed: boolean) => ({
        json:
          type === "AdminDocReview"
            ? [
                {
                  ...original,
                  ...(changed ? { contentType: "application/pdf" } : {}),
                },
              ]
            : {
                attachmentFiles: [
                  {
                    ...original,
                    ...(changed ? { contentType: "application/pdf" } : {}),
                  },
                ],
              },
      });
      const result = await runEngine({
        tasks: [
          { taskType: type, initialDownloaded: true, attachments: [original] },
          later,
        ],
        responses: {
          ["GET " + attachments]: [reply(false), reply(false), reply(true)],
        },
      });
      expect(result.report?.results[0]?.status).toBe("ATTACHMENTS_CHANGED");
      expect(result.downloads).toHaveLength(1);
      expect(result.requests.every((request) => request.method === "GET")).toBe(
        true,
      );
      expect(
        result.requests.some((request) => request.path.includes("later-task")),
      ).toBe(false);
    },
  );

  it.each([
    "application/pdf",
    "application/zip",
    "application/x-zip-compressed",
    "application/vnd.bdoc-1.0",
    "Application/PDF; charset=binary",
  ])(
    "enforces metadata %s with a generic HTTP MIME and filename",
    async (contentType) => {
      const result = await runEngine({
        tasks: [
          {
            taskType: "ExamineDoc",
            files: [genericFile],
            attachments: [
              { fileId: "file-1", name: "document.bin", contentType },
            ],
          },
          later,
        ],
      });
      expectHalted(result);
      expect(result.report?.results[0]?.status).toBe("DOWNLOAD_INCOMPLETE");
    },
  );

  it("retains a stronger MIME from a duplicate fileId alias", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [genericFile],
          attachments: [
            { fileId: "file-1", name: "document.bin", main: true },
            { fileId: "file-1", contentType: "application/vnd.bdoc-1.0" },
          ],
        },
        later,
      ],
    });
    expectHalted(result);
  });

  it.each([
    { kind: "boolean", contentType: true },
    { kind: "number", contentType: 42 },
    { kind: "array", contentType: [] },
    { kind: "object", contentType: {} },
  ])("rejects a malformed MIME value: $kind", async ({ contentType }) => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc", files: [genericFile] }, later],
      responses: {
        ["GET " + attachmentPath]: [
          { json: { attachmentFiles: [{ fileId: "file-1", contentType }] } },
        ],
      },
    });
    expectHalted(result);
    expect(
      result.requests.some((request) =>
        request.path.startsWith("/api/file-storage/"),
      ),
    ).toBe(false);
  });

  it("halts before saving bytes when the metadata MIME changes during download", async () => {
    const attachment = { fileId: "file-1", name: "document.bin" };
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc", files: [genericFile] }, later],
      responses: {
        ["GET " + attachmentPath]: [
          { json: { attachmentFiles: [attachment] } },
          {
            json: {
              attachmentFiles: [
                { ...attachment, contentType: "application/vnd.bdoc-1.0" },
              ],
            },
          },
        ],
      },
    });
    expectHalted(result);
    expect(result.report?.results[0]?.status).toBe("ATTACHMENTS_CHANGED");
  });

  it("checks HTTP and metadata requirements together", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [
            {
              ...genericFile,
              body: "%PDF-1.7\nfixture",
              contentType: "application/pdf",
            },
          ],
          attachments: [{ fileId: "file-1", contentType: "application/zip" }],
        },
        later,
      ],
    });
    expectHalted(result);
  });

  it.each(["pdf", "zip", "bdoc", "null", "absent"])(
    "accepts a valid file with %s metadata",
    async (kind) => {
      const contentType =
        kind === "pdf"
          ? "application/pdf"
          : kind === "zip"
            ? "application/zip"
            : kind === "bdoc"
              ? "application/vnd.bdoc-1.0"
              : kind === "null"
                ? null
                : undefined;
      const body =
        kind === "bdoc"
          ? await signedBdocFixture()
          : kind === "zip"
            ? zipFixture([{ name: "payload.txt", body: "payload" }])
            : "%PDF-1.7\nfixture";
      const result = await runEngine({
        tasks: [
          {
            taskType: "ExamineDoc",
            files: [{ ...genericFile, body }],
            attachments: [
              { fileId: "file-1", name: "document.bin", contentType },
            ],
          },
        ],
      });
      expect(result.report?.results[0]?.status).toBe("READ_MARKED");
      expect(result.downloads).toHaveLength(1);
    },
  );
});

describe("captured primary tasks table", () => {
  it("ignores keyed rows outside the primary task table before applying the limit", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      config: { taskTypes: ["ExamineDoc"], maxTasks: 1, intervalMs: 100 },
      preparePage(window) {
        const table = window.document.querySelector("table")!;
        table.setAttribute("data-testid", "task-table");
        table.insertAdjacentHTML(
          "beforebegin",
          '<table><tbody><tr data-row-key="ExamineDoc#other-doc#other-task#NEW"><td>History task</td></tr></tbody></table>',
        );
      },
    });
    expect(result.report?.results.map((task) => task.taskId)).toEqual([
      "task-1",
    ]);
    expect(result.report?.summary.outcome).toBe("success");
    expect(
      result.requests.some((request) => /other-task/.test(request.path)),
    ).toBe(false);
    expect(result.report?.results[0]?.title).toBe("ExamineDoc notice");
  });

  it("ignores nested keyed tables inside a task row", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      preparePage(window) {
        window.document
          .querySelector("table")!
          .setAttribute("data-testid", "task-table");
        window.document
          .querySelector("td")!
          .insertAdjacentHTML(
            "beforeend",
            '<table><tbody><tr data-row-key="ExamineDoc#other-doc#other-task#NEW"><td>Nested history</td></tr></tbody></table>',
          );
      },
    });
    expect(result.report?.results.map((task) => task.taskId)).toEqual([
      "task-1",
    ]);
    expect(result.report?.summary.outcome).toBe("success");
    expect(
      result.requests.some((request) => /other-task/.test(request.path)),
    ).toBe(false);
    expect(result.report?.results[0]?.title).toBe("ExamineDoc notice");
  });

  it("keeps badges on the same primary rows as the processing queue", async () => {
    const result = await runBadges({
      html: '<table><tr data-row-key="OutDocExamine#outside#outside#NEW"><td>Outside</td></tr></table><div data-testid="task-table"><table><tr data-row-key="ExamineDoc#doc#task#NEW"><td>Primary<table><tr data-row-key="IntDocExamine#nested#nested#NEW"><td>Nested</td></tr></table></td></tr></table></div>',
    });
    expect(result.final.badges.map((badge) => badge.taskType)).toEqual([
      "ExamineDoc",
    ]);
  });
});
