import { createHash } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import type { EngineConfig } from "../src/features/task-processing/settings";
import { crc32, signedBdocFixture, zipFixture } from "./helpers/archive";
import { type EngineExecution, runEngine } from "./helpers/engine-harness";
import { engineFunctions } from "./helpers/source";

const filePath = "GET /api/file-storage/public/v2/file?fileId=file-1";
const adminActions =
  "GET /api/order/public/v1/tasks/adminDocReview/number-task-1/actions";
const adminMetadata = "GET /api/task-management/public/v1/task/task-1";
const later = { taskType: "IntDocExamine", taskId: "later-task" };
const config = (
  taskTypes: EngineConfig["taskTypes"],
  maxTasks = 0,
): EngineConfig => ({ taskTypes, maxTasks, intervalMs: 100 });
const unsigned = () =>
  zipFixture([{ name: "document.pdf", body: "%PDF-1.7\nunsigned payload" }]);
const runFile = (name: string, body: Uint8Array<ArrayBuffer>) =>
  runEngine({
    tasks: [
      { taskType: "ExamineDoc", files: [{ id: "file-1", name, body }] },
      later,
    ],
  });
function expectBlocked(result: EngineExecution) {
  expect(result.downloads).toHaveLength(0);
  expect(
    result.requests.filter((request) => request.method !== "GET"),
  ).toHaveLength(0);
  expect(
    result.requests.some((request) => request.path.includes("later-task")),
  ).toBe(false);
  expect(result.report?.summary.readMarkedTotal).toBe(0);
}
function fixtureEntries(bytes: Uint8Array<ArrayBuffer>) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint16(bytes.length - 12, true);
  let central = view.getUint32(bytes.length - 6, true);
  const entries: { name: string; body: Uint8Array<ArrayBuffer> }[] = [];
  for (let index = 0; index < count; index++) {
    const method = view.getUint16(central + 10, true);
    const size = view.getUint32(central + 20, true);
    const nameLength = view.getUint16(central + 28, true);
    const local = view.getUint32(central + 42, true);
    const start =
      local +
      30 +
      view.getUint16(local + 26, true) +
      view.getUint16(local + 28, true);
    const compressed = bytes.subarray(start, start + size);
    entries.push({
      name: new TextDecoder().decode(
        bytes.subarray(central + 46, central + 46 + nameLength),
      ),
      body: Uint8Array.from(
        method === 8 ? inflateRawSync(compressed) : compressed,
      ),
    });
    central +=
      46 +
      nameLength +
      view.getUint16(central + 30, true) +
      view.getUint16(central + 32, true);
  }
  return entries;
}

describe("current audit: discovery and reporting (7, 8, 20, 23)", () => {
  it.each([
    { hidden: true },
    { ariaHidden: true },
    { inert: true },
    { rowStyle: "display:none" },
    { rowStyle: "visibility:hidden" },
    { rowStyle: "visibility:collapse" },
    { rowStyle: "content-visibility:hidden" },
    { rowStyle: "opacity:0" },
    { hidden: true, keySource: "parent" as const },
  ])(
    "never lets an invisible row consume the selected limit: %j",
    async (hidden) => {
      const result = await runEngine({
        tasks: [
          { taskType: "ExamineDoc", taskId: "hidden-task", ...hidden },
          { taskType: "ExamineDoc", taskId: "visible-task" },
        ],
        config: config(["ExamineDoc"], 1),
      });
      expect(result.report?.results.map((task) => task.taskId)).toEqual([
        "visible-task",
      ]);
      expect(
        result.requests.some((request) => request.path.includes("hidden-task")),
      ).toBe(false);
    },
  );
  it.each(["react-props", "react-fiber", "parent"] as const)(
    "keeps %s rows in DOM order before applying the limit",
    async (keySource) => {
      const result = await runEngine({
        tasks: [
          { taskType: "ExamineDoc", keySource },
          { taskType: "IntDocExamine" },
        ],
        config: config(["ExamineDoc", "IntDocExamine"], 1),
      });
      expect(result.report?.results.map((task) => task.taskId)).toEqual([
        "task-1",
      ]);
      expect(
        result.requests.some((request) => request.path.includes("task-2")),
      ).toBe(false);
    },
  );
  it("finishes an empty task-type selection result successfully without querying unrelated tasks", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }],
      config: config(["AdminDocReview"]),
    });
    expect(result.launch).toEqual({ started: true });
    expect(result.report?.summary).toMatchObject({
      outcome: "success",
      processedTasks: 0,
    });
    expect(result.requests).toEqual([]);
  });
  it("keeps task-type labels out of the original title", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc", title: "Original notice title" }],
      taskTypeBadges: true,
    });
    expect(result.report?.results[0]?.title).toBe("Original notice title");
    expect(result.preflight?.results[0]?.title).toBe("Original notice title");
  });
});

describe("current audit: file classification and confidentiality (3, 9, 10, 14, 15)", () => {
  it.each(["n".repeat(246) + ".bdoc", "unsigned.adoc.", "unsigned.bdoc   "])(
    "requires signatures using the full source filename: %s",
    async (name) => {
      const result = await runFile(name, unsigned());
      expectBlocked(result);
      expect(result.report?.results[0]?.files[0]?.error).toContain("mimetype");
    },
  );
  it("preserves the extension while shortening a valid signed download name", async () => {
    const result = await runFile(
      "n".repeat(246) + ".bdoc",
      await signedBdocFixture(),
    );
    const file = result.report?.results[0]?.files[0];
    expect(file?.status).toBe("DOWNLOAD_COMPLETED");
    expect(file?.fileName.length).toBeLessThanOrEqual(250);
    expect(file?.fileName).toMatch(/\.bdoc$/);
    expect(file?.verification?.cryptoSignatureVerified).toBe(true);
  });
  it("does not substitute ZIP verification for the expected PDF format", async () => {
    const result = await runFile("notice.pdf", unsigned());
    expectBlocked(result);
    expect(result.report?.results[0]?.files[0]?.error).toContain("PDF imzası");
  });
  it.each([
    { status: 206, headers: { "content-range": "bytes 0-16/100000" } },
    { status: 206, headers: {} as Record<string, string> },
    { status: 200, headers: { "content-range": "bytes 0-16/100000" } },
  ])("rejects a partial file response: %j", async ({ status, headers }) => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc", initialDownloaded: true }, later],
      responses: {
        [filePath]: [
          {
            status,
            body: "%PDF-1.7\nfragment",
            contentType: "application/pdf",
            headers,
          },
        ],
      },
    });
    expectBlocked(result);
    expect(result.report?.results[0]?.files[0]?.error).toContain("natamam");
  });
  it.each([
    { confidential: false, isConfidential: true },
    { confidential: true, isConfidential: false },
  ])("fails closed on confidentiality aliases: %j", async (flags) => {
    const result = await runEngine({
      tasks: [
        {
          taskType: "ExamineDoc",
          attachments: [{ fileId: "file-1", name: "private.pdf", ...flags }],
        },
        later,
      ],
    });
    expectBlocked(result);
    expect(result.report?.results[0]?.counts.confidentialSkipped).toBe(1);
    expect(
      result.requests.some((request) =>
        request.path.startsWith("/api/file-storage/"),
      ),
    ).toBe(false);
  });
  it("rejects a malformed confidentiality flag instead of treating it as false", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }, later],
      responses: {
        "GET /api/karg/public/v1/incoming/documents/document-1/attachmentFiles":
          [
            {
              json: {
                attachmentFiles: [
                  {
                    fileId: "file-1",
                    confidential: "false",
                    isConfidential: true,
                  },
                ],
              },
            },
          ],
      },
    });
    expectBlocked(result);
    expect(result.report?.results[0]?.status).toBe("TASK_ERROR");
  });
  it.each(["broken.zip", "broken.adoc", "broken.bdoc"])(
    "rejects an oversized known archive before parsing it: %s",
    async (name) => {
      const inspect = new Function(
        "CONFIG",
        engineFunctions("inspectZip") + "; return inspectZip;",
      )({ MAX_VERIFY_SIZE_BYTES: 100 * 1024 * 1024 }) as (
        blob: Pick<Blob, "size">,
        name: string,
      ) => Promise<{ valid: boolean | null }>;
      await expect(
        inspect({ size: 101 * 1024 * 1024 }, name),
      ).resolves.toMatchObject({ valid: false });
    },
  );
});

describe("current audit: AdminDocReview state and stop (11, 12, 21)", () => {
  it.each([2, 3, 4])(
    "does not mutate an Admin task read during status call %s",
    async (readOnStatusCall) => {
      const result = await runEngine({
        tasks: [{ taskType: "AdminDocReview", readOnStatusCall }, later],
      });
      expect(result.report?.results[0]?.status).toBe("ALREADY_READ");
      expect(result.report?.summary.skippedAlreadyRead).toBe(1);
      expect(
        result.requests.some((request) =>
          request.path.includes("/review/complete/"),
        ),
      ).toBe(false);
      expect(result.report?.results.at(-1)?.taskId).toBe("later-task");
    },
  );
  it("recognizes positive READ metadata before consulting now-unavailable actions", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "AdminDocReview" }, later],
      responses: {
        [adminMetadata]: [
          { json: { task: { taskNumber: "number-task-1", status: "NEW" } } },
          { json: { task: { taskNumber: "number-task-1", status: "NEW" } } },
          {
            json: {
              task: {
                taskNumber: "number-task-1",
                status: "READ",
                lastAction: { code: "READ" },
              },
            },
          },
        ],
        [adminActions]: [{ json: { reviewComplete: true } }, { status: 403 }],
      },
    });
    expect(result.report?.results[0]?.status).toBe("ALREADY_READ");
    expect(
      result.requests.filter(
        (request) => "GET " + request.path === adminActions,
      ),
    ).toHaveLength(1);
    expect(
      result.requests.some((request) =>
        request.path.includes("/review/complete/"),
      ),
    ).toBe(false);
    expect(result.report?.summary.outcome).toBe("success");
  });
  it("confirms a completed read from metadata when post-completion actions are forbidden", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "AdminDocReview" }, later],
      responses: {
        [adminActions]: [
          { json: { reviewComplete: true } },
          { json: { reviewComplete: true } },
          { status: 403 },
        ],
      },
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    expect(result.report?.results[0]?.readConfirmation?.confirmed).toBe(true);
    expect(
      result.requests.filter(
        (request) => "GET " + request.path === adminActions,
      ),
    ).toHaveLength(2);
    expect(result.report?.results.at(-1)?.taskId).toBe("later-task");
  });
  it("polls metadata without requiring action availability while waiting for read confirmation", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "AdminDocReview", neverConfirmRead: true }, later],
      responses: {
        [adminActions]: [
          { json: { reviewComplete: true } },
          { json: { reviewComplete: true } },
          { status: 403 },
        ],
      },
    });
    expect(result.report?.results[0]?.status).toBe("SERVER_READ_UNCONFIRMED");
    expect(
      result.requests.filter(
        (request) => "GET " + request.path === adminActions,
      ),
    ).toHaveLength(2);
  });
  it("does not count safe stop during a GET retry as a file error", async () => {
    const result = await runEngine({
      tasks: [{ taskType: "ExamineDoc" }, later],
      responses: { [filePath]: [{ status: 503 }] },
      stopAtRequest: filePath,
    });
    expect(result.report?.summary).toMatchObject({
      outcome: "stopped",
      taskErrors: 0,
      fileErrors: 0,
    });
    expect(result.report?.results[0]?.status).toBe("STOPPED_BY_USER");
    expect(
      result.report?.results[0]?.files.some(
        (file) => file.status === "FILE_ERROR",
      ),
    ).toBe(false);
    expect(
      result.requests.filter((request) => request.method !== "GET"),
    ).toEqual([]);
  });
});

describe("current audit: ZIP encodings and structure (16, 17)", () => {
  it.each([true, false])(
    "accepts a valid data descriptor with signature=%s",
    async (descriptorSignature) => {
      const result = await runFile(
        "descriptor.zip",
        zipFixture([
          {
            name: "file.txt",
            body: "valid payload",
            method: 8,
            flags: 8,
            descriptorSignature,
          },
        ]),
      );
      expect(result.report?.results[0]?.files[0]?.verification?.valid).toBe(
        true,
      );
      expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    },
  );
  it("rejects a missing mandatory data descriptor", async () => {
    const result = await runFile(
      "missing.zip",
      zipFixture([
        { name: "file.txt", body: "payload", flags: 8, omitDescriptor: true },
      ]),
    );
    expectBlocked(result);
    expect(result.report?.results[0]?.files[0]?.error).toContain(
      "data descriptor",
    );
  });
  it.each([4, 8, 12])(
    "rejects a corrupted descriptor field at byte %s",
    async (field) => {
      const body = zipFixture([
        { name: "file.txt", body: "payload", flags: 8 },
      ]);
      const view = new DataView(body.buffer, body.byteOffset, body.byteLength);
      const central = view.getUint32(body.length - 6, true);
      body[central - 16 + field]! ^= 1;
      const result = await runFile("corrupt.zip", body);
      expectBlocked(result);
      expect(result.report?.results[0]?.files[0]?.error).toContain(
        "data descriptor",
      );
    },
  );
  it("rejects nonzero starting disk on a central entry", async () => {
    const result = await runFile(
      "split.zip",
      zipFixture([{ name: "file.txt", body: "payload", startDisk: 1 }]),
    );
    expectBlocked(result);
    expect(result.report?.results[0]?.files[0]?.error).toContain("disk");
  });
  it("preserves distinct CP437 file names", async () => {
    const body = zipFixture([
      {
        name: "é.txt",
        rawName: new Uint8Array([0x82, 46, 116, 120, 116]),
        flags: 0,
        body: "first",
      },
      {
        name: "ü.txt",
        rawName: new Uint8Array([0x81, 46, 116, 120, 116]),
        flags: 0,
        body: "second",
      },
    ]);
    const result = await runFile("cp437.zip", body);
    expect(
      result.report?.results[0]?.files[0]?.verification?.entries?.map(
        (entry) => entry.name,
      ),
    ).toEqual(["é.txt", "ü.txt"]);
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
  });
  it("preserves valid UTF-8 names when the encoding bit is set", async () => {
    const result = await runFile(
      "utf8.zip",
      zipFixture([{ name: "Əlavə-通知.txt", body: "payload" }]),
    );
    expect(
      result.report?.results[0]?.files[0]?.verification?.entries?.[0]?.name,
    ).toBe("Əlavə-通知.txt");
  });
  it("rejects invalid UTF-8 instead of replacing bytes in file names", async () => {
    const result = await runFile(
      "bad-utf8.zip",
      zipFixture([
        {
          name: "unused",
          rawName: new Uint8Array([0x82, 46, 116]),
          flags: 0x800,
          body: "payload",
        },
      ]),
    );
    expectBlocked(result);
    expect(result.report?.results[0]?.files[0]?.error).toContain("UTF-8");
  });
  it.each([true, false])(
    "uses a Unicode Path extra field only when its CRC matches: %s",
    async (validCrc) => {
      const rawName = new TextEncoder().encode("legacy.txt");
      const unicode = new TextEncoder().encode("Əlavə-通知.txt");
      const extra = new Uint8Array(9 + unicode.length);
      const view = new DataView(extra.buffer);
      view.setUint16(0, 0x7075, true);
      view.setUint16(2, 5 + unicode.length, true);
      extra[4] = 1;
      view.setUint32(5, (crc32(rawName) ^ (validCrc ? 0 : 1)) >>> 0, true);
      extra.set(unicode, 9);
      const result = await runFile(
        "unicode-extra.zip",
        zipFixture([
          { name: "legacy.txt", rawName, flags: 0, extra, body: "payload" },
        ]),
      );
      expect(
        result.report?.results[0]?.files[0]?.verification?.entries?.[0]?.name,
      ).toBe(validCrc ? "Əlavə-通知.txt" : "legacy.txt");
      expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    },
  );
  it("rejects overlapping local entry records", async () => {
    const inner = zipFixture([{ name: "inside.txt", body: "payload" }]);
    const innerView = new DataView(inner.buffer);
    const innerLocal = inner.slice(
      0,
      innerView.getUint32(inner.length - 6, true),
    );
    const body = zipFixture([
      { name: "outer.bin", body: innerLocal },
      { name: "inside.txt", body: "payload" },
    ]);
    const view = new DataView(body.buffer);
    const central = view.getUint32(body.length - 6, true);
    const second =
      central +
      46 +
      view.getUint16(central + 28, true) +
      view.getUint16(central + 30, true);
    const outerData = 30 + view.getUint16(26, true) + view.getUint16(28, true);
    view.setUint32(second + 42, outerData, true);
    const result = await runFile("overlap.zip", body);
    expectBlocked(result);
    expect(result.report?.results[0]?.files[0]?.error).toContain("üst-üstə");
  });
});

describe("current audit: signature binding and digest fixtures (18, 25)", () => {
  it("rejects an empty Signature whose signed nodes were moved to unrelated siblings", async () => {
    const entries = fixtureEntries(await signedBdocFixture());
    const signature = entries.find((entry) =>
      entry.name.endsWith("signatures0.xml"),
    )!;
    signature.body = new TextEncoder().encode(
      new TextDecoder()
        .decode(signature.body)
        .replace(
          '<Signature xmlns="http://www.w3.org/2000/09/xmldsig#">',
          '<Envelope xmlns="http://www.w3.org/2000/09/xmldsig#"><Signature></Signature>',
        )
        .replace(/<\/Signature>$/, "</Envelope>"),
    );
    expectBlocked(await runFile("empty-signature.bdoc", zipFixture(entries)));
  });
  it("rejects ambiguous duplicate SignedInfo children", async () => {
    const entries = fixtureEntries(await signedBdocFixture());
    const signature = entries.find((entry) =>
      entry.name.endsWith("signatures0.xml"),
    )!;
    signature.body = new TextEncoder().encode(
      new TextDecoder()
        .decode(signature.body)
        .replace("</SignedInfo>", "</SignedInfo><SignedInfo></SignedInfo>"),
    );
    expectBlocked(
      await runFile("duplicate-signed-info.bdoc", zipFixture(entries)),
    );
  });
  it("builds and accepts a real SHA-256 payload reference", async () => {
    const body = await signedBdocFixture({
      digestAlgorithm: "http://www.w3.org/2001/04/xmlenc#sha256",
    });
    const entries = fixtureEntries(body);
    const xml = new TextDecoder().decode(
      entries.find((entry) => entry.name.endsWith("signatures0.xml"))!.body,
    );
    const payload = entries.find(
      (entry) => entry.name === "document.pdf",
    )!.body;
    const declaredDigest =
      /<Reference[^>]*>[\s\S]*?<DigestValue>([^<]+)<\/DigestValue>/.exec(
        xml,
      )?.[1];
    expect(declaredDigest).toBe(
      createHash("sha256").update(payload).digest("base64"),
    );
    const result = await runFile("sha256.bdoc", body);
    expect(
      result.report?.results[0]?.files[0]?.verification?.signature
        ?.referenceResults?.[0]?.status,
    ).toBe("VALID");
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
  });
});

describe("current audit: stream total deadline (19)", () => {
  function fixture(stepMs: number) {
    let now = 0;
    let cancelled = false;
    let reads = 0;
    const reader = {
      read: () => {
        now += stepMs;
        return Promise.resolve(
          ++reads <= 3
            ? { done: false, value: new Uint8Array([reads]) }
            : { done: true },
        );
      },
      cancel: async () => {
        cancelled = true;
      },
      releaseLock() {},
    };
    const read = new Function(
      "CONFIG",
      "Date",
      "fail",
      engineFunctions("timed", "readLimitedStream") +
        ";return readLimitedStream;",
    )({ BODY_TIMEOUT_MS: 60_000 }, { now: () => now }, (message: string) => {
      throw new Error(message);
    }) as (
      stream: Pick<ReadableStream<Uint8Array>, "getReader">,
      limit: number,
      label: string,
    ) => Promise<Uint8Array>;
    return {
      execute: () =>
        read(
          { getReader: () => reader } as unknown as ReadableStream<Uint8Array>,
          100,
          "fixture stream",
        ),
      cancelled: () => cancelled,
    };
  }
  it("rejects a ready read after the total deadline without waiting for a timer", async () => {
    const test = fixture(31_000);
    await expect(test.execute()).rejects.toThrow("vaxt limiti");
    expect(test.cancelled()).toBe(true);
  });
  it("still accepts a ready stream that finishes inside its deadline", async () => {
    const test = fixture(1_000);
    await expect(test.execute()).resolves.toEqual(new Uint8Array([1, 2, 3]));
    expect(test.cancelled()).toBe(false);
  });
});
