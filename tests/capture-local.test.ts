import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import type {
  Attachment,
  TaskInfo,
} from "../src/features/task-processing/engine-types";
import {
  type FixtureResponse,
  runEngine,
  type TaskFixture,
} from "./helpers/engine-harness";

// Optional integration against the user's local evidence. No captured token,
// personal data or document bytes are copied into the test fixtures or output.
const captureRoot = resolve(
  process.env.AVIS_CAPTURE_ROOT ?? "catched/catcher-AI-f2aada23",
);
const indexPath = resolve(captureRoot, "08_documents/container_index.jsonl");
const containers: { sha256: string; source: string; format: string }[] =
  existsSync(indexPath)
    ? readFileSync(indexPath, "utf8")
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line))
        .filter((entry) => entry.format === "zip_container")
    : [];

interface CaptureExchange {
  request: { method: string; url: string };
  response: {
    headers: { name: string; value: string }[];
    content: { text?: string; encoding?: string };
  };
  _rawCapture?: { responseBodyState?: string };
}
const exchangesPath = resolve(captureRoot, "04_network/exchanges/file-storage");
const fileExchanges = existsSync(exchangesPath)
  ? readdirSync(exchangesPath)
      .filter((name) => name.endsWith(".json"))
      .flatMap((name) => {
        const exchange = JSON.parse(
          readFileSync(resolve(exchangesPath, name), "utf8"),
        ) as CaptureExchange;
        return exchange.request.method === "GET" &&
          exchange._rawCapture?.responseBodyState === "captured"
          ? [{ id: name.replace(/\.json$/, ""), ...exchange }]
          : [];
      })
  : [];

const captureContracts = [
  {
    type: "AdminDocReview",
    module: "order",
    statusPattern: /\/tasks\/exec\/review\/[^/]+$/,
  },
  {
    type: "ExamineDoc",
    module: "karg",
    statusPattern: /\/incoming\/tasks\/exec\/[^/]+\/readTaskInfo$/,
  },
  {
    type: "IntDocExamine",
    module: "internal",
    statusPattern: /\/tasks\/acquaintce\/[^/]+$/,
  },
  {
    type: "OutDocExamine",
    module: "outgoing",
    statusPattern: /\/tasks\/acquaintance\/[^/]+$/,
  },
];
const mhtmlPartsPath = resolve(captureRoot, "07_ui/mhtml_parts");
const capturedTables = existsSync(mhtmlPartsPath)
  ? readdirSync(mhtmlPartsPath, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => ({
        id: entry.name,
        file: resolve(mhtmlPartsPath, entry.name, "0001.html"),
      }))
      .filter(({ file }) => existsSync(file))
  : [];

describe.skipIf(capturedTables.length === 0)(
  "local captured task tables",
  () => {
    it.each(capturedTables)(
      "discovers the primary rows in MHTML $id",
      async ({ file }) => {
        // Parse saved markup without running captured scripts or loading resources.
        const dom = new JSDOM(readFileSync(file, "utf8"));
        try {
          const table = dom.window.document.querySelector<HTMLElement>(
            '[data-testid="task-table"]',
          );
          expect(table).not.toBeNull();
          const fixtures = new Map<string, TaskFixture>();
          for (const row of table!.querySelectorAll("[data-row-key]")) {
            const [taskType, documentId, taskId] = row
              .getAttribute("data-row-key")!
              .split("#");
            if (
              !taskType ||
              !documentId ||
              !taskId ||
              !captureContracts.some((contract) => contract.type === taskType)
            )
              continue;
            fixtures.set(taskType + "#" + taskId, {
              taskType,
              documentId,
              taskId,
              taskNumber: taskId,
              alreadyRead: true,
            });
          }
          expect(fixtures.size).toBeGreaterThan(0);
          const result = await runEngine({
            tasks: [...fixtures.values()],
            preparePage(window) {
              window.document.body.innerHTML = table!.outerHTML;
            },
          });
          expect(result.launch?.started).toBe(true);
          expect(result.report?.summary.outcome).toBe("success");
          expect(
            result.preflight?.results.map(
              (task) => task.taskType + "#" + task.taskId,
            ),
          ).toEqual([...fixtures.keys()]);
          expect(
            result.preflight?.results.every((task) => !task.eligible),
          ).toBe(true);
          expect(result.downloads).toEqual([]);
          expect(
            result.requests.every((request) => request.method === "GET"),
          ).toBe(true);
        } finally {
          dom.window.close();
        }
      },
    );
  },
);
function readExchange(module: string, id: string): CaptureExchange {
  return JSON.parse(
    readFileSync(
      resolve(captureRoot, `04_network/exchanges/${module}/${id}.json`),
      "utf8",
    ),
  );
}
function capturedJson<T>(exchange: CaptureExchange): T {
  return JSON.parse(exchange.response.content.text ?? "null") as T;
}

function capturedJsonReply(exchange: CaptureExchange): FixtureResponse {
  return {
    body: Uint8Array.from(
      Buffer.from(
        exchange.response.content.text ?? "",
        exchange.response.content.encoding === "base64" ? "base64" : "utf8",
      ),
    ),
    headers: Object.fromEntries(
      exchange.response.headers.map(({ name, value }) => [
        name.toLowerCase(),
        value,
      ]),
    ),
  };
}

// Keep every task's status snapshot separate, including repeated statuses for
// the same document. A different task/document must never borrow its manifest.
const replayCases = captureContracts.flatMap((contract) => {
  const directory = resolve(
    captureRoot,
    "04_network/exchanges",
    contract.module,
  );
  if (!existsSync(directory)) return [];
  const exchanges = readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => ({
      id: name.replace(/\.json$/, ""),
      exchange: readExchange(contract.module, name.replace(/\.json$/, "")),
    }));
  return exchanges
    .filter(
      ({ exchange }) =>
        exchange.request.method === "GET" &&
        contract.statusPattern.test(new URL(exchange.request.url).pathname) &&
        exchange._rawCapture?.responseBodyState === "captured",
    )
    .map(({ id, exchange }) => {
      const info = capturedJson<TaskInfo>(exchange);
      const documentId = String(
        info.registerNumber ??
          info.document?.registerNumber ??
          info.document?.documentNumber,
      );
      const attachments = exchanges.find(({ exchange: candidate }) => {
        const path = new URL(candidate.request.url).pathname;
        return (
          candidate.request.method === "GET" &&
          path.endsWith("/" + documentId + "/attachmentFiles") &&
          candidate._rawCapture?.responseBodyState === "captured"
        );
      })?.id;
      return { ...contract, status: id, attachments, documentId };
    });
});

describe.skipIf(fileExchanges.length === 0)(
  "local captured API and file flows",
  () => {
    it.each(replayCases.filter((fixture) => fixture.attachments !== undefined))(
      "replays $type $status with its matching manifest and complete file bytes",
      async (fixture) => {
        const status = readExchange(fixture.module, fixture.status);
        const attachmentsReply = readExchange(
          fixture.module,
          fixture.attachments!,
        );
        const info = capturedJson<TaskInfo>(status);
        const attachmentData = capturedJson<
          Attachment[] | { attachmentFiles: Attachment[] }
        >(attachmentsReply);
        const attachments = Array.isArray(attachmentData)
          ? attachmentData
          : attachmentData.attachmentFiles;
        const taskId = new URL(status.request.url).pathname
          .split("/")
          .filter(Boolean)
          .at(fixture.type === "ExamineDoc" ? -2 : -1)!;
        const documentId = String(
          info.registerNumber ??
            info.document?.registerNumber ??
            info.document?.documentNumber,
        );
        const files = attachments.map((attachment) => {
          const exchange = fileExchanges.find(
            (candidate) =>
              new URL(candidate.request.url).searchParams.get("fileId") ===
              attachment.fileId,
          );
          expect(
            exchange,
            "A complete captured file body must exist",
          ).toBeDefined();
          const content = exchange!.response.content;
          return {
            id: attachment.fileId!,
            name: attachment.name ?? attachment.fileName ?? "capture.bin",
            body: Uint8Array.from(
              Buffer.from(
                content.text ?? "",
                content.encoding === "base64" ? "base64" : "utf8",
              ),
            ),
            contentType: exchange!.response.headers.find(
              (header) => header.name.toLowerCase() === "content-type",
            )?.value,
            headers: Object.fromEntries(
              exchange!.response.headers.map(({ name, value }) => [
                name.toLowerCase(),
                value,
              ]),
            ),
          };
        });
        // Only the initial status is observed evidence. Later status transitions are
        // modeled by the isolated harness; they are not claimed as captured replies.
        const result = await runEngine({
          tasks: [
            {
              taskType: fixture.type,
              taskId,
              taskNumber: taskId,
              documentId,
              files,
              attachments,
            },
          ],
          responses: {
            ["GET " + new URL(status.request.url).pathname]: [
              capturedJsonReply(status),
            ],
            ["GET " + new URL(attachmentsReply.request.url).pathname]: [
              capturedJsonReply(attachmentsReply),
            ],
          },
        });
        expect(result.report?.results[0]?.error).toBeNull();
        expect(result.report?.results[0]?.status).toBe("READ_MARKED");
        expect(result.downloads).toHaveLength(files.length);
        expect(
          result.requests.filter((request) =>
            request.path.startsWith("/api/file-storage/"),
          ),
        ).toHaveLength(files.length);
      },
    );

    it.each(replayCases.filter((fixture) => fixture.attachments === undefined))(
      "validates $type $status without borrowing another document's missing manifest",
      async (fixture) => {
        const exchange = readExchange(fixture.module, fixture.status);
        const path = new URL(exchange.request.url).pathname;
        const taskId = path.split("/").at(-1)!;
        const result = await runEngine({
          tasks: [
            {
              taskType: fixture.type,
              taskId,
              documentId: fixture.documentId,
              attachments: [],
            },
          ],
          responses: {
            ["GET " + path]: [
              capturedJsonReply(exchange),
              capturedJsonReply(exchange),
            ],
          },
        });
        // The empty manifest is a model of unavailable evidence, not a claim
        // that the captured document had no attachments.
        expect(result.report?.results[0]?.status).toBe("NO_ATTACHMENTS");
        expect(
          result.requests.every((request) => request.method === "GET"),
        ).toBe(true);
        expect(result.downloads).toEqual([]);
      },
    );
  },
);

describe.skipIf(containers.length === 0)(
  "local AVIS capture compatibility",
  () => {
    it.each(containers)("verifies BDOC $sha256", async (container) => {
      const body = Uint8Array.from(
        readFileSync(resolve(captureRoot, container.source)),
      );
      const result = await runEngine({
        tasks: [
          {
            taskType: "ExamineDoc",
            files: [{ id: "capture-file", name: "capture.adoc", body }],
          },
        ],
      });
      expect(result.report?.results[0]?.files[0]?.error).toBeUndefined();
      expect(result.report?.results[0]?.files[0]?.verification).toMatchObject({
        type: "BDOC",
        valid: true,
        cryptoSignatureVerified: true,
        certificateTrustChainVerified: false,
      });
    });
    it.each(fileExchanges)(
      "processes the complete captured file response $id",
      async (exchange) => {
        const headers = Object.fromEntries(
          exchange.response.headers.map(({ name, value }) => [
            name.toLowerCase(),
            value,
          ]),
        );
        const disposition = headers["content-disposition"] ?? "";
        const encodedName = disposition.match(
          /filename\*=UTF-8''([^;]+)/i,
        )?.[1];
        const name = encodedName
          ? decodeURIComponent(encodedName)
          : "capture.pdf";
        const content = exchange.response.content;
        const body = Uint8Array.from(
          Buffer.from(
            content.text ?? "",
            content.encoding === "base64" ? "base64" : "utf8",
          ),
        );
        const result = await runEngine({
          tasks: [
            {
              taskType: "ExamineDoc",
              files: [
                {
                  id: "capture-file",
                  name,
                  body,
                  contentType: headers["content-type"],
                  headers,
                },
              ],
            },
          ],
        });
        expect(result.report?.results[0]?.files[0]?.error).toBeUndefined();
        expect(result.report?.results[0]?.status).toBe("READ_MARKED");
        expect(result.downloads).toHaveLength(1);
        if (exchange.id === "H00009") {
          expect(
            result.report?.results[0]?.files[0]?.verification,
          ).toMatchObject({
            type: "BDOC",
            valid: true,
            cryptoSignatureVerified: true,
          });
          expect(result.downloads[0]?.name).toMatch(/\.adoc$/);
        }
      },
    );
  },
);
