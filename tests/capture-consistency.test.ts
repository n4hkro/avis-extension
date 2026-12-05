import { describe, expect, it } from "vitest";
import type { Attachment } from "../src/features/task-processing/engine-types";
import {
  type FixtureResponse,
  runEngine,
  tokenFixture,
} from "./helpers/engine-harness";

const contracts = [
  {
    type: "AdminDocReview",
    attachments: "/api/order/public/v1/primary/document-1/attachmentFiles",
    status: "/api/order/public/v1/tasks/exec/review/number-task-1",
    read: "PUT /api/order/public/v1/tasks/review/complete/number-task-1",
    downloaded: "downloaded",
  },
  {
    type: "ExamineDoc",
    attachments:
      "/api/karg/public/v1/incoming/documents/document-1/attachmentFiles",
    status: "/api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo",
    read: "POST /api/karg/public/v1/incoming/tasks/exec/task-1/markAsRead",
    downloaded: "downloaded",
  },
  {
    type: "IntDocExamine",
    attachments: "/api/internal/public/v1/documents/document-1/attachmentFiles",
    status: "/api/internal/public/v1/tasks/acquaintce/task-1",
    read: "POST /api/internal/public/v1/tasks/acquaintce/task-1/markAsRead",
    downloaded: "downloaded",
  },
  {
    type: "OutDocExamine",
    attachments: "/api/outgoing/public/v1/documents/document-1/attachmentFiles",
    status: "/api/outgoing/public/v1/tasks/acquaintance/task-1",
    read: "POST /api/outgoing/public/v1/tasks/acquaintance/task-1/markAsRead",
    downloaded: "isDownloaded",
  },
];
const later = { taskType: "ExamineDoc", taskId: "later-task" };
const original: Attachment[] = [
  {
    fileId: "file-1",
    name: "notice.pdf",
    main: true,
    attachmentType: "MAIN_SIGN",
    fileHash: "opaque-version-1",
  },
];
const list = (type: string, files: Attachment[]): FixtureResponse => ({
  json: type === "AdminDocReview" ? files : { attachmentFiles: files },
});
const hasMutation = (requests: { method: string }[]) =>
  requests.some((request) => request.method !== "GET");
const hasLater = (requests: { path: string }[]) =>
  requests.some((request) => request.path.includes("later-task"));

describe.each(contracts)("capture consistency: $type", (contract) => {
  it("uses fresh responses and rejects redirects for every portal operation", async () => {
    const result = await runEngine({ tasks: [{ taskType: contract.type }] });
    expect(result.report?.summary.outcome).toBe("success");
    expect(
      result.requests.every((request) => request.cache === "no-store"),
    ).toBe(true);
    expect(
      result.requests.every((request) => request.redirect === "error"),
    ).toBe(true);
  });

  it.each([
    "added",
    "removed",
    "replaced",
    "hash",
    "confidential",
    "main",
  ] as const)(
    "blocks mutations when attachments change after the download: %s",
    async (change) => {
      let changed = original.map((file) => ({ ...file }));
      switch (change) {
        case "added":
          changed.push({ fileId: "new-file", name: "new.pdf" });
          break;
        case "removed":
          changed = [];
          break;
        case "replaced":
          changed[0]!.fileId = "replacement-file";
          break;
        case "hash":
          changed[0]!.fileHash = "opaque-version-2";
          break;
        case "confidential":
          changed[0]!.isConfidential = true;
          break;
        case "main":
          changed[0]!.main = false;
          changed[0]!.attachmentType = "ADDENDUM";
          break;
      }
      const result = await runEngine({
        tasks: [{ taskType: contract.type, attachments: original }, later],
        responses: {
          ["GET " + contract.attachments]: [
            list(contract.type, original),
            list(contract.type, original), // Fresh check before the native save.
            list(contract.type, changed),
          ],
        },
      });
      expect(result.downloads).toHaveLength(1);
      expect(result.report?.results[0]?.status).toBe("ATTACHMENTS_CHANGED");
      expect(result.report?.summary.outcome).toBe("error");
      expect(hasMutation(result.requests)).toBe(false);
      expect(hasLater(result.requests)).toBe(false);
    },
  );

  it("accepts a reordered list and repeated identical attachment rows", async () => {
    const files = [
      { id: "file-1", name: "notice.pdf" },
      { id: "file-2", name: "extra.pdf" },
    ];
    const attachments = [
      ...original,
      { fileId: "file-2", name: "extra.pdf", fileHash: "opaque-extra" },
    ];
    const reordered = [attachments[1]!, attachments[0]!, attachments[1]!];
    const result = await runEngine({
      tasks: [{ taskType: contract.type, files, attachments }],
      responses: {
        ["GET " + contract.attachments]: [
          list(contract.type, attachments),
          list(contract.type, reordered),
          list(contract.type, reordered),
        ],
      },
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    expect(result.downloads).toHaveLength(2);
  });

  it("fails closed if the final attachment list cannot be loaded", async () => {
    const result = await runEngine({
      tasks: [{ taskType: contract.type, attachments: original }, later],
      responses: {
        ["GET " + contract.attachments]: [
          list(contract.type, original),
          list(contract.type, original),
          { status: 503 },
          { status: 503 },
        ],
      },
    });
    expect(result.downloads).toHaveLength(1);
    expect(result.report?.results[0]?.error).toContain("HTTP 503");
    expect(hasMutation(result.requests)).toBe(false);
    expect(hasLater(result.requests)).toBe(false);
  });

  it("honors stop during the last attachment check", async () => {
    const result = await runEngine({
      tasks: [{ taskType: contract.type }, later],
      stopAtRequest: "GET " + contract.attachments,
      stopAtOccurrence: 3,
    });
    expect(result.report?.summary.outcome).toBe("stopped");
    expect(hasMutation(result.requests)).toBe(false);
    expect(hasLater(result.requests)).toBe(false);
  });

  it("checks a supplied top-level task number as well as nested identities", async () => {
    const result = await runEngine({
      tasks: [{ taskType: contract.type }, later],
      responses: {
        ["GET " + contract.status]: [
          {
            json: {
              [contract.downloaded]: true,
              isRead: false,
              taskNumber: "another-task",
            },
          },
        ],
      },
    });
    expect(result.downloads).toEqual([]);
    expect(result.report?.results[0]?.error).toContain("taskNumber");
    expect(hasMutation(result.requests)).toBe(false);
    expect(hasLater(result.requests)).toBe(false);
  });

  it.each<FixtureResponse>([
    { body: "<html>Login</html>", contentType: "text/html" },
    { body: "{broken", contentType: "application/json" },
    { json: { error: "operation denied" } },
    { json: { errors: [{ code: "operation denied" }] } },
    { json: { validationException: { code: "invalid" } } },
  ])("does not accept an invalid HTTP 200 mutation body: %j", async (reply) => {
    const result = await runEngine({
      tasks: [{ taskType: contract.type, initialDownloaded: true }, later],
      responses: { [contract.read]: [reply] },
    });
    expect(result.report?.results[0]?.status).toBe("TASK_ERROR");
    expect(result.report?.results[0]?.readConfirmation).toBeNull();
    expect(
      result.requests.filter(
        (request) => request.method + " " + request.path === contract.read,
      ),
    ).toHaveLength(1);
    expect(hasLater(result.requests)).toBe(false);
  });
});

describe("capture consistency: login session", () => {
  it.each([
    { sub: "another-employee" },
    { fin: "another-fin" },
    { sessionId: "another-login" },
    { iss: "another-issuer" },
  ])(
    "halts before saving an in-flight file if the login changes: %j",
    async (claims) => {
      const result = await runEngine({
        tasks: [{ taskType: "ExamineDoc" }, later],
        refreshTokenAtRequest: {
          path: "GET /api/file-storage/public/v2/file?fileId=file-1",
          token: tokenFixture(claims),
        },
      });
      expect(result.downloads).toEqual([]);
      expect(result.report?.results[0]?.error).toContain("sessiyası dəyişdi");
      expect(hasMutation(result.requests)).toBe(false);
      expect(hasLater(result.requests)).toBe(false);
    },
  );

  it("halts after logout without saving the in-flight file", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }, later],
      refreshTokenAtRequest: {
        path: "GET /api/file-storage/public/v2/file?fileId=file-1",
        token: null,
      },
    });
    expect(result.downloads).toEqual([]);
    expect(result.report?.results[0]?.error).toContain("JWT tapılmadı");
    expect(hasMutation(result.requests)).toBe(false);
    expect(hasLater(result.requests)).toBe(false);
  });

  it("allows token renewal for the same employee and login", async () => {
    const refreshed = tokenFixture({
      iat: 123,
      exp: 456,
      permissions: ["updated"],
    });
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      refreshTokenAtRequest: {
        path: "GET /api/file-storage/public/v2/file?fileId=file-1",
        token: refreshed,
      },
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    expect(result.requests.at(-1)?.headers.authorization).toBe(
      "Bearer " + refreshed,
    );
    expect(JSON.stringify([result.report, result.logs])).not.toContain(
      refreshed,
    );
  });
});

describe("capture consistency: mutation confirmation", () => {
  it("rechecks the ORDER manifest after its downloaded PUT and before complete", async () => {
    const contract = contracts[0]!;
    const result = await runEngine({
      tasks: [{ taskType: contract.type, attachments: original }, later],
      responses: {
        ["GET " + contract.attachments]: [
          list(contract.type, original),
          list(contract.type, original),
          list(contract.type, original),
          list(contract.type, []),
        ],
      },
    });
    expect(result.report?.results[0]?.status).toBe("ATTACHMENTS_CHANGED");
    expect(
      result.requests
        .filter((request) => request.method !== "GET")
        .map((request) => request.path),
    ).toEqual(["/api/order/public/v1/tasks/review/downloaded/number-task-1"]);
    expect(hasLater(result.requests)).toBe(false);
  });

  it.each(contracts.slice(1))(
    "preserves an accepted $type mutation when its confirmation fails",
    async (contract) => {
      const unread = { json: { [contract.downloaded]: true, isRead: false } };
      const result = await runEngine({
        tasks: [{ taskType: contract.type }, later],
        responses: {
          ["GET " + contract.status]: [
            unread,
            unread,
            unread,
            unread,
            unread,
            { status: 403 },
          ],
        },
      });
      expect(result.report?.results[0]).toMatchObject({
        status: "SERVER_READ_UNCONFIRMED",
        readConfirmation: {
          accepted: true,
          confirmed: false,
          error: expect.stringContaining("HTTP 403"),
        },
      });
      expect(
        result.requests.filter(
          (request) => request.method + " " + request.path === contract.read,
        ),
      ).toHaveLength(1);
      expect(hasLater(result.requests)).toBe(false);
    },
  );

  it("rejects conflicting opaque hashes for the same storage ID before downloading", async () => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          attachments: [
            ...original,
            { ...original[0]!, fileHash: "different-version" },
          ],
        },
      ],
    });
    expect(result.downloads).toEqual([]);
    expect(result.report?.results[0]?.error).toContain("ziddiyyətli fileHash");
    expect(hasMutation(result.requests)).toBe(false);
  });
});
