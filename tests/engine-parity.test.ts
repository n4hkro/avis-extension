import { describe, expect, it } from "vitest";
import { signedBdocFixture, zipFixture } from "./helpers/archive";
import {
  type EngineScenario,
  fakeToken,
  runEngine,
} from "./helpers/engine-harness";

async function parity(scenario: EngineScenario) {
  const original = await runEngine(scenario, "upstream");
  const migrated = await runEngine(scenario, "typescript");
  // The TypeScript engine now reports and applies the UI's task selection and
  // limit. Keep full request/file/report parity checks for everything else.
  if (original.report && migrated.report) {
    original.report.config.TASK_TYPE_FILTERS =
      migrated.report.config.TASK_TYPE_FILTERS;
    original.report.config.MAX_TASKS = migrated.report.config.MAX_TASKS;
    const configLog = original.logs.find(
      (entry) => Array.isArray(entry) && entry[2] === "Tənzimləmələr:",
    ) as unknown[] | undefined;
    const loggedConfig = configLog?.[3] as
      | { TASK_TYPE_FILTERS: string[] | null; MAX_TASKS: number }
      | undefined;
    if (loggedConfig) {
      loggedConfig.TASK_TYPE_FILTERS = migrated.report.config.TASK_TYPE_FILTERS;
      loggedConfig.MAX_TASKS = migrated.report.config.MAX_TASKS;
    }
  }
  expect(migrated).toEqual(original);
  return migrated;
}

const filePath = "/api/file-storage/public/v2/file?fileId=file-1";
const postReadPath =
  "/api/karg/public/v1/incoming/tasks/exec/task-1/markAsRead";
const adminDownloadedPath =
  "/api/order/public/v1/tasks/review/downloaded/number-task-1";
const nextTask = { taskType: "IntDocExamine", taskId: "later-task" };

describe("upstream and TypeScript engine behavior", () => {
  it.each(["AdminDocReview", "ExamineDoc", "IntDocExamine", "OutDocExamine"])(
    "fully processes %s with identical requests, files, delays, logs and reports",
    async (taskType) => {
      const result = await parity({ tasks: [{ taskType }] });
      expect(result.report?.summary.processedTasks).toBe(1);
      expect(result.downloads).toHaveLength(1);
      expect(result.report?.results[0]?.status).toBe(
        ["AdminDocReview", "ExamineDoc"].includes(taskType)
          ? "READ_MARKED"
          : "DOWNLOAD_COMPLETE",
      );
      expect(result.aliasesRetained).toBe(true);
      expect(result.downloadResultsRetained).toBe(true);
      expect(result.running).toBe(false);
      expect(result.stop).toBe(false);
      for (const request of result.requests) {
        expect(request.headers.authorization).toBe("Bearer " + fakeToken);
        expect(request.headers["x-authorization"]).toBe("Bearer " + fakeToken);
        expect(request.credentials).toBe("same-origin");
        expect(request.headers["x-request-id"]).toMatch(
          /^fixture-request-\d+$/,
        );
      }
      const download = result.requests.find(
        (request) => request.path === filePath,
      );
      expect(download?.headers["x-task-id"]).toBe("task-1");
      expect(download?.headers.accept).toBe("*/*");
      expect(download?.headers.accepts).toBeUndefined();
    },
  );

  it("finishes each task before discovering server state for the next", async () => {
    const result = await parity({
      tasks: [
        { taskType: "AdminDocReview", taskId: "admin", taskNumber: "order-77" },
        { taskType: "ExamineDoc", taskId: "incoming" },
        { taskType: "IntDocExamine", taskId: "internal" },
        { taskType: "OutDocExamine", taskId: "outgoing" },
      ],
    });
    const paths = result.requests.map(
      (request) => request.method + " " + request.path,
    );
    expect(
      paths.indexOf("PUT /api/order/public/v1/tasks/review/complete/order-77"),
    ).toBeLessThan(
      paths.indexOf(
        "GET /api/karg/public/v1/incoming/tasks/exec/incoming/readTaskInfo",
      ),
    );
    expect(
      paths.indexOf(
        "POST /api/karg/public/v1/incoming/tasks/exec/incoming/markAsRead",
      ),
    ).toBeLessThan(
      paths.indexOf("GET /api/internal/public/v1/tasks/acquaintce/internal"),
    );
    expect(result.report?.summary.readMarkedTotal).toBe(2);
    const mutations = result.requests.filter(
      (request) => request.method !== "GET",
    );
    expect(mutations.map((request) => request.method)).toEqual([
      "PUT",
      "PUT",
      "POST",
    ]);
    expect(mutations.map((request) => request.body)).toEqual([
      null,
      '{"comment":""}',
      '{"comment":""}',
    ]);
  });

  it.each(["dom", "react-props", "react-fiber", "parent"] as const)(
    "discovers and deduplicates %s row keys",
    async (keySource) => {
      const result = await parity({
        tasks: [{ taskType: "IntDocExamine", keySource, duplicateRows: 2 }],
      });
      expect(result.report?.summary.processedTasks).toBe(1);
      expect(result.downloads).toHaveLength(1);
    },
  );

  it("shows unknown types without querying or mutating them", async () => {
    const result = await parity({
      tasks: [{ taskType: "FutureTask", title: "Unknown notice" }],
    });
    expect(result.requests).toEqual([]);
    expect(result.notice).toContain("FutureTask");
    expect(result.report?.summary.skippedUnknownTaskCount).toBe(1);
    expect(result.report?.summary.processedTasks).toBe(0);
  });

  it("keeps unknown tasks out of a mixed processing queue", async () => {
    const result = await parity({
      tasks: [
        { taskType: "FutureTask", taskId: "unknown" },
        { taskType: "IntDocExamine", taskId: "known" },
      ],
    });
    expect(
      result.requests.some((request) => request.path.includes("unknown")),
    ).toBe(false);
    expect(result.report?.summary.processedTasks).toBe(1);
    expect(result.unknown?.[0]?.count).toBe(1);
  });

  it("applies the selected maximum and never queries tasks after that limit", async () => {
    const scenario: EngineScenario = {
      tasks: [
        { taskType: "AdminDocReview" },
        { taskType: "ExamineDoc" },
        { taskType: "IntDocExamine" },
        { taskType: "OutDocExamine" },
      ],
      config: {
        taskTypes: [
          "AdminDocReview",
          "ExamineDoc",
          "IntDocExamine",
          "OutDocExamine",
        ],
        maxTasks: 3,
        intervalMs: 275,
      },
    };
    const result = await runEngine(scenario);
    expect(result.report?.summary.processedTasks).toBe(3);
    expect(result.report?.summary.filesDownloadedTriggered).toBe(3);
    expect(result.report?.config.MAX_TASKS).toBe(3);
    expect(result.report?.config.TASK_TYPE_FILTERS).toEqual(
      scenario.config?.taskTypes,
    );
    expect(result.report?.results.map((task) => task.taskType)).toEqual([
      "AdminDocReview",
      "ExamineDoc",
      "IntDocExamine",
    ]);
    expect(
      result.requests.some((request) => request.path.includes("task-4")),
    ).toBe(false);
    expect(result.delays.filter((delay) => delay === 275)).toHaveLength(6);

    const original = await runEngine(scenario, "upstream");
    expect(original.report?.summary.processedTasks).toBe(4);
  });

  it("applies the selected task types before applying the maximum", async () => {
    const result = await runEngine({
      tasks: [
        { taskType: "AdminDocReview" },
        { taskType: "ExamineDoc" },
        { taskType: "IntDocExamine" },
        { taskType: "OutDocExamine" },
      ],
      config: { taskTypes: ["OutDocExamine"], maxTasks: 3 },
    });
    expect(result.report?.summary.processedTasks).toBe(1);
    expect(result.report?.results.map((task) => task.taskType)).toEqual([
      "OutDocExamine",
    ]);
    expect(
      result.requests.some(
        (request) =>
          request.path.includes("/api/internal/") ||
          request.path.includes("/api/karg/") ||
          request.path.includes("/api/order/"),
      ),
    ).toBe(false);
  });

  it("retains a zero task limit as unlimited", async () => {
    const result = await parity({
      tasks: [{ taskType: "IntDocExamine" }, { taskType: "OutDocExamine" }],
      config: {
        taskTypes: ["IntDocExamine", "OutDocExamine"],
        maxTasks: 0,
        intervalMs: 275,
      },
    });
    expect(result.report?.summary.processedTasks).toBe(2);
    expect(result.report?.config.TASK_TYPE_FILTERS).toEqual([
      "IntDocExamine",
      "OutDocExamine",
    ]);
    expect(result.report?.config.MAX_TASKS).toBe(0);
    expect(result.delays.filter((delay) => delay === 275)).toHaveLength(4);
  });

  it.each([1, 999999])(
    "clamps the fixed interval %s without timing randomization",
    async (intervalMs) => {
      const result = await parity({
        tasks: [{ taskType: "IntDocExamine" }],
        config: { intervalMs },
      });
      expect(result.report?.config.DOWNLOAD_DELAY_MS).toBe(
        intervalMs === 1 ? 100 : 60000,
      );
      expect(result.report?.config.TASK_DELAY_MS).toBe(
        intervalMs === 1 ? 100 : 60000,
      );
    },
  );

  it("retains standalone console defaults when extension config is absent", async () => {
    const result = await parity({
      tasks: [{ taskType: "OutDocExamine" }],
      config: null,
    });
    expect(result.report?.config.DOWNLOAD_DELAY_MS).toBe(1200);
    expect(result.report?.config.TASK_DELAY_MS).toBe(800);
  });

  it.each([
    { tasks: [], error: "tapşırıq sətri aşkar edilmədi" },
    {
      tasks: [],
      path: "/member/incoming-document/123",
      error: "detal səhifəsindəsiniz",
    },
    {
      tasks: [{ taskType: "ExamineDoc" }],
      token: null,
      error: "JWT tapılmadı",
    },
    {
      tasks: [{ taskType: "ExamineDoc" }],
      token: "not-a-jwt",
      error: "JWT tapılmadı",
    },
    {
      tasks: [{ taskType: "ExamineDoc" }],
      webpack: "missing" as const,
      error: "Webpack runtime tapılmadı",
    },
    {
      tasks: [{ taskType: "ExamineDoc" }],
      webpack: "missing-module" as const,
      error: "90205 əldə edilmədi",
    },
    {
      tasks: [{ taskType: "ExamineDoc" }],
      webpack: "missing-generator" as const,
      error: "generator (90205._3) tapılmadı",
    },
  ])(
    "reports a setup failure and clears the running flag: $error",
    async ({ error, ...scenario }) => {
      const result = await parity(scenario);
      expect(result.state?.error).toContain(error);
      expect(result.running).toBe(false);
      expect(result.requests).toEqual([]);
    },
  );

  it("does not start a second engine while one is already running", async () => {
    const result = await parity({
      tasks: [{ taskType: "ExamineDoc" }],
      alreadyRunning: true,
    });
    expect(result.requests).toEqual([]);
    expect(result.running).toBe(true);
    expect(result.report).toBeNull();
  });
});

describe("read-action prerequisites and safe stop", () => {
  it("normalizes AdminDocReview fileName, isConfidential and MAIN_SIGN", async () => {
    const result = await parity({
      tasks: [
        {
          taskType: "AdminDocReview",
          attachments: [
            {
              fileId: "file-1",
              fileName: "notice.pdf",
              attachmentType: "MAIN_SIGN",
              isConfidential: false,
            },
          ],
        },
      ],
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    expect(result.report?.results[0]?.files[0]?.main).toBe(true);
  });

  it("requires the AdminDocReview primary attachment before sending any mutation", async () => {
    const result = await parity({
      tasks: [
        {
          taskType: "AdminDocReview",
          attachments: [
            { fileId: "file-1", name: "notice.pdf", attachmentType: "EXTRA" },
          ],
        },
        nextTask,
      ],
    });
    expect(result.report?.results[0]?.status).toBe(
      "MAIN_ATTACHMENT_NOT_CONFIRMED",
    );
    expect(
      result.requests.filter((request) => request.method !== "GET"),
    ).toEqual([]);
    expect(
      result.requests.some((request) => request.path.includes("later-task")),
    ).toBe(false);
  });

  it("uses the resolved taskNumber and skips an already-confirmed download mutation", async () => {
    const result = await parity({
      tasks: [
        {
          taskType: "AdminDocReview",
          taskNumber: 77,
          initialDownloaded: true,
        },
      ],
    });
    const mutations = result.requests.filter(
      (request) => request.method !== "GET",
    );
    expect(mutations.map((request) => request.path)).toEqual([
      "/api/order/public/v1/tasks/review/complete/77",
    ]);
    expect(result.report?.results[0]?.downloadConfirmation?.mutationSent).toBe(
      false,
    );
  });

  it("does not complete review when reviewComplete is unavailable", async () => {
    const result = await parity({
      tasks: [{ taskType: "AdminDocReview", reviewComplete: false }, nextTask],
    });
    expect(result.report?.results[0]?.status).toBe("TASK_ERROR");
    expect(result.report?.summary.adminDocReviewReadActionUnavailable).toBe(1);
    expect(
      result.requests
        .filter((request) => request.method === "PUT")
        .map((request) => request.path),
    ).toEqual([adminDownloadedPath]);
  });

  it.each(["AdminDocReview", "ExamineDoc"])(
    "does not mark %s read without downloaded=true",
    async (taskType) => {
      const result = await parity({
        tasks: [{ taskType, neverConfirmDownloaded: true }, nextTask],
      });
      expect(result.report?.results[0]?.status).toBe(
        "SERVER_DOWNLOAD_UNCONFIRMED",
      );
      expect(result.report?.results[0]?.downloadConfirmation?.attempts).toBe(8);
      expect(
        result.requests.some((request) =>
          /markAsRead|review\/complete/.test(request.path),
        ),
      ).toBe(false);
      expect(
        result.requests.some((request) => request.path.includes("later-task")),
      ).toBe(false);
    },
  );

  it("waits for isRead=true after ExamineDoc POST and halts if it never appears", async () => {
    const result = await parity({
      tasks: [{ taskType: "ExamineDoc", neverConfirmRead: true }, nextTask],
    });
    expect(result.report?.results[0]?.status).toBe("SERVER_READ_UNCONFIRMED");
    expect(result.report?.results[0]?.readConfirmation?.attempts).toBe(8);
    expect(
      result.requests.filter((request) => request.method === "POST"),
    ).toHaveLength(1);
    expect(
      result.requests.some((request) => request.path.includes("later-task")),
    ).toBe(false);
  });

  it("skips tasks the server already reports as read", async () => {
    const result = await parity({
      tasks: [{ taskType: "ExamineDoc", alreadyRead: true }],
    });
    expect(result.report?.summary.skippedAlreadyRead).toBe(1);
    expect(result.downloads).toEqual([]);
  });

  it.each([2, 3, 5])(
    "handles a competing read at status check %s without repeating the mutation",
    async (readOnStatusCall) => {
      const result = await parity({
        tasks: [{ taskType: "ExamineDoc", readOnStatusCall }],
      });
      expect(result.report?.results[0]?.status).toBe("ALREADY_READ");
      expect(result.requests.some((request) => request.method === "POST")).toBe(
        false,
      );
    },
  );

  it("finishes the current file and stops before the next file or read action", async () => {
    const result = await parity({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [
            { id: "file-1", name: "first.pdf" },
            { id: "file-2", name: "second.pdf" },
          ],
        },
        nextTask,
      ],
      stopAtRequest: "GET " + filePath,
    });
    expect(result.report?.results[0]?.status).toBe("STOPPED_BY_USER");
    expect(result.downloads.map((file) => file.name)).toEqual(["first.pdf"]);
    expect(
      result.requests.filter((request) => request.method !== "GET"),
    ).toEqual([]);
    expect(
      result.requests.some((request) => request.path.includes("later-task")),
    ).toBe(false);
  });

  it("honors a stop received during preflight before starting attachments", async () => {
    const result = await parity({
      tasks: [{ taskType: "ExamineDoc" }],
      stopAtRequest:
        "GET /api/karg/public/v1/incoming/tasks/exec/task-1/readTaskInfo",
    });
    expect(result.report?.summary.haltedOnTask?.status).toBe("STOPPED_BY_USER");
    expect(result.report?.summary.processedTasks).toBe(0);
    expect(result.requests).toHaveLength(1);
  });

  it.each([
    { key: "POST " + postReadPath, taskType: "ExamineDoc" },
    { key: "PUT " + adminDownloadedPath, taskType: "AdminDocReview" },
  ])(
    "never retries state-changing requests: $key",
    async ({ key, taskType }) => {
      const result = await parity({
        tasks: [{ taskType }, nextTask],
        responses: { [key]: [{ status: 500, json: { error: "fixture" } }] },
      });
      expect(
        result.requests.filter(
          (request) => request.method + " " + request.path === key,
        ),
      ).toHaveLength(1);
      expect(result.report?.results[0]?.status).toBe("TASK_ERROR");
    },
  );
});

describe("attachment selection, integrity and error parity", () => {
  it("orders main attachments first and deduplicates numeric/string IDs", async () => {
    const result = await parity({
      tasks: [
        {
          taskType: "IntDocExamine",
          files: [
            { id: 1, name: "extra.pdf" },
            { id: 2, name: "main.pdf" },
          ],
          attachments: [
            { fileId: 1, name: "extra.pdf" },
            { fileId: "1", name: "duplicate.pdf" },
            { fileId: 2, name: "main.pdf", main: true },
          ],
        },
      ],
    });
    expect(result.downloads.map((file) => file.name)).toEqual([
      "main.pdf",
      "extra.pdf",
    ]);
    expect(result.report?.summary.duplicateSkipped).toBe(1);
  });

  it.each([
    {
      attachment: { fileId: "file-1", name: "private.pdf", confidential: true },
      count: "confidentialSkipped",
    },
    { attachment: { name: "missing.pdf" }, count: "missingFileId" },
  ] as const)(
    "reports $count and halts the queue",
    async ({ attachment, count }) => {
      const result = await parity({
        tasks: [
          { taskType: "ExamineDoc", attachments: [attachment] },
          nextTask,
        ],
      });
      expect(result.report?.results[0]?.status).toBe("DOWNLOAD_INCOMPLETE");
      expect(result.report?.summary[count]).toBe(1);
      expect(result.requests.some((request) => request.method !== "GET")).toBe(
        false,
      );
      expect(
        result.requests.some((request) => request.path.includes("later-task")),
      ).toBe(false);
    },
  );

  it("accepts nonempty binary files as explicitly unverified", async () => {
    const result = await parity({
      tasks: [
        {
          taskType: "IntDocExamine",
          files: [{ id: "file-1", name: "data.bin", body: "binary fixture" }],
        },
      ],
    });
    expect(result.report?.results[0]?.counts.unverified).toBe(1);
    expect(result.report?.results[0]?.files[0]?.verification?.valid).toBeNull();
  });

  it("sanitizes unsafe file names without changing the source attachment metadata", async () => {
    const result = await parity({
      tasks: [
        {
          taskType: "IntDocExamine",
          attachments: [
            { fileId: "file-1", name: "../sənəd:?.pdf", main: true },
          ],
        },
      ],
    });
    expect(result.downloads[0]?.name).toBe("_sənəd__.pdf");
    expect(result.report?.results[0]?.files[0]?.sha256).toMatch(
      /^[a-f0-9]{64}$/,
    );
  });

  it.each([
    { name: "empty.pdf", body: "", error: "Fayl boşdur" },
    {
      name: "invalid.pdf",
      body: "not a PDF",
      error: "PDF imzası düzgün deyil",
    },
    { name: "invalid.bdoc", body: "not a ZIP", error: "ZIP imzası tapılmadı" },
    {
      name: "response.pdf",
      body: "<html>session</html>",
      contentType: "text/html",
      error: "JSON/HTML",
    },
    {
      name: "response.pdf",
      body: "{}",
      contentType: "application/problem+json",
      error: "JSON/HTML",
    },
    {
      name: "large.pdf",
      body: "%PDF-",
      reportedBlobSize: 251 * 1024 * 1024,
      error: "maksimum limitdən böyükdür",
    },
  ])(
    "retains failure handling for $name / $error",
    async ({ error, ...file }) => {
      const result = await parity({
        tasks: [
          { taskType: "ExamineDoc", files: [{ id: "file-1", ...file }] },
          nextTask,
        ],
      });
      expect(result.report?.results[0]?.files[0]?.error).toContain(error);
      expect(result.report?.results[0]?.status).toBe("DOWNLOAD_INCOMPLETE");
      expect(result.downloads).toEqual([]);
      expect(result.requests.some((request) => request.method !== "GET")).toBe(
        false,
      );
    },
  );

  it.each([429, 500, 502, 503, 504])(
    "retries transient GET %s once",
    async (status) => {
      const result = await parity({
        tasks: [{ taskType: "IntDocExamine" }],
        responses: {
          ["GET " + filePath]: [{ status, json: { error: "transient" } }],
        },
      });
      expect(
        result.requests.filter((request) => request.path === filePath),
      ).toHaveLength(2);
      expect(result.delays).toContain(900);
      expect(result.downloads).toHaveLength(1);
    },
  );

  it("retries a failed GET connection once", async () => {
    const result = await parity({
      tasks: [{ taskType: "IntDocExamine" }],
      responses: {
        ["GET " + filePath]: [{ throwError: "Fixture connection reset" }],
      },
    });
    expect(
      result.requests.filter((request) => request.path === filePath),
    ).toHaveLength(2);
    expect(result.downloads).toHaveLength(1);
  });

  it("does not retry authorization failures", async () => {
    const result = await parity({
      tasks: [{ taskType: "ExamineDoc" }],
      responses: {
        ["GET " + filePath]: [{ status: 403, json: { error: "forbidden" } }],
      },
    });
    expect(
      result.requests.filter((request) => request.path === filePath),
    ).toHaveLength(1);
    expect(result.report?.summary.fileErrors).toBe(1);
  });

  it.each([0, 8])(
    "validates real ZIP bytes with compression method %s",
    async (method) => {
      const body = zipFixture([
        { name: "payload.txt", body: "Archive fixture", method },
      ]);
      const result = await parity({
        tasks: [
          {
            taskType: "IntDocExamine",
            files: [{ id: "file-1", name: "archive.zip", body }],
          },
        ],
      });
      expect(result.downloads).toHaveLength(1);
      expect(
        result.report?.results[0]?.files[0]?.verification?.entries?.[0]?.status,
      ).toBe("VALID");
    },
  );

  it.each([
    {
      name: "CRC mismatch",
      entries: [{ name: "one.txt", body: "one", corruptCrc: true }],
      error: "CRC32",
    },
    {
      name: "encrypted entry",
      entries: [{ name: "one.txt", body: "one", flags: 1 }],
      error: "Şifrələnmiş",
    },
    {
      name: "unsupported compression",
      entries: [{ name: "one.txt", body: "one", method: 9 }],
      error: "compression method",
    },
    {
      name: "duplicate name",
      entries: [
        { name: "one.txt", body: "one" },
        { name: "one.txt", body: "two" },
      ],
      error: "təkrarlanan fayl adı",
    },
    {
      name: "different local header",
      entries: [{ name: "one.txt", localName: "two.txt", body: "one" }],
      error: "header-ləri uyğun deyil",
    },
    {
      name: "wrong size",
      entries: [{ name: "one.txt", body: "one", declaredSize: 99 }],
      error: "fayl ölçüsü uyğun deyil",
    },
  ])(
    "rejects $name before download or mutation",
    async ({ entries, error }) => {
      const body = zipFixture(entries);
      const result = await parity({
        tasks: [
          {
            taskType: "ExamineDoc",
            files: [{ id: "file-1", name: "bad.zip", body }],
          },
        ],
      });
      expect(result.downloads).toEqual([]);
      expect(result.report?.results[0]?.files[0]?.error).toContain(error);
    },
  );

  it("rejects ZIP64 archives", async () => {
    const body = zipFixture([{ name: "one.txt", body: "one" }], true);
    const result = await parity({
      tasks: [
        {
          taskType: "IntDocExamine",
          files: [{ id: "file-1", name: "zip64.zip", body }],
        },
      ],
    });
    expect(result.report?.results[0]?.files[0]?.error).toContain("ZIP64");
  });

  it("rejects unsigned BDOC containers", async () => {
    const body = zipFixture([
      { name: "mimetype", body: "application/vnd.bdoc-1.0" },
    ]);
    const result = await parity({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [{ id: "file-1", name: "unsigned.bdoc", body }],
        },
      ],
    });
    expect(result.report?.results[0]?.files[0]?.error).toContain(
      "Signature XML tapılmadı",
    );
    expect(result.downloads).toEqual([]);
  });

  it("verifies a real RSA-SHA512 signature, certificate key and internal digests", async () => {
    const body = await signedBdocFixture();
    const result = await parity({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [{ id: "file-1", name: "signed.bdoc", body }],
        },
      ],
    });
    expect(result.report?.results[0]?.status).toBe("READ_MARKED");
    const signature =
      result.report?.results[0]?.files[0]?.verification?.signature;
    expect(signature?.verified).toBe(true);
    expect(signature?.rsaSignatureVerified).toBe(true);
    expect(signature?.certificatePublicKeyMatchesRSAKeyValue).toBe(true);
    expect(signature?.certificateDigestStatus).toBe("VALID");
    expect(signature?.certificateTrustChainVerified).toBe(false);
  });

  it.each([
    { corruptDigest: true },
    { corruptSignature: true },
    { corruptCertificateDigest: true },
    { mismatchedCertificate: true },
    { transforms: true },
    { referenceUri: "#missing" },
    { canonicalizationMethod: "unsupported-c14n" },
    { signatureMethod: "unsupported-rsa" },
    { digestAlgorithm: "unsupported-digest" },
  ])("retains BDOC signature rejection: %j", async (options) => {
    const body = await signedBdocFixture(options);
    const result = await parity({
      tasks: [
        {
          taskType: "ExamineDoc",
          files: [{ id: "file-1", name: "bad-signature.adoc", body }],
        },
      ],
    });
    expect(result.downloads).toEqual([]);
    expect(result.report?.results[0]?.status).toBe("DOWNLOAD_INCOMPLETE");
    expect(result.requests.some((request) => request.method !== "GET")).toBe(
      false,
    );
  });
});
