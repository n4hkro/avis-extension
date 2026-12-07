import assert from "node:assert/strict";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { type BrowserContext, chromium, type Page } from "playwright-core";
import type { EngineRun } from "../src/features/task-processing/engine-types.ts";
import type { ExtensionReply, PortalStatus } from "../src/shared/protocol.ts";
import { pdfDocument } from "../tests/fixtures/pdf-document.ts";
import {
  signedBdocFixture,
  unicodePathExtra,
  zipFixture,
} from "../tests/helpers/archive.ts";

interface Task {
  taskId: string;
  documentId: string;
  fileId: string;
  title: string;
  hidden?: boolean;
  reactOnly?: boolean;
  staleReact?: "props" | "fiber" | "child";
  staleDom?: boolean;
  taskStatus?: string;
}
interface Scenario {
  name: string;
  fileName: string;
  body: Uint8Array<ArrayBuffer>;
  status?: number;
  headers?: Record<string, string>;
  contentType?: string;
  tasks?: Task[];
  blocked?: boolean;
  expectedTask?: string;
  expectedType?: string;
  expectedFileName?: string;
  attachments?: unknown[];
  attachmentIdentity?: Record<string, unknown>;
  refreshedAttachmentIdentity?: Record<string, unknown>;
  actionsResponse?: Record<string, unknown>;
  statusReplies?: (Record<string, unknown> | null)[];
  expectedDownloadsOnFailure?: number;
  expectedMutationsOnFailure?: number;
  refreshedAttachments?: unknown[];
  refreshAfterAttachmentCall?: number;
  mutationResponse?: {
    body: string;
    contentType: string;
    status?: number;
    headers?: Record<string, string>;
  };
  changeSessionDuringFile?: boolean;
  transientSessionDuringFile?: boolean;
  changeStorageSessionDuringFile?: boolean;
  statusBody?: Uint8Array<ArrayBuffer>;
  navigateDuringFile?: boolean;
  unrelatedRows?: boolean;
  deviceInfo?: { ip: string; mac: string; userName: string };
  firstFileFailure?: boolean;
  expectedFileRequests?: number;
  expectedSkippedInProgress?: number;
  busyDuringConfirmation?: boolean;
  busyAt?: "manifest" | "file" | "retry";
  readDuringFile?: boolean;
  revokeAfterActions?: boolean;
  tableState?:
    | "loading"
    | "busy"
    | "spinner"
    | "empty"
    | "hidden-first"
    | "multiple"
    | "data-region"
    | "missing-region"
    | "missing-table"
    | "missing-tbody"
    | "multiple-regions"
    | "multiple-tables"
    | "multiple-tbodies"
    | "hidden-tbody"
    | "conflicting-status"
    | "conflicting-react-status"
    | "hidden-region"
    | "data-thead"
    | "data-tfoot";
  expectedStartupError?: string;
}
type AuditWorkerGlobal = typeof globalThis & {
  browser?: typeof chrome;
  __avisNativeAudit?: {
    reached: Promise<void>;
    release(): void;
    restore(): void;
    active: number;
    peak: number;
    completed: number;
  };
};
function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
async function deadline<T>(promise: Promise<T>, ms = 20_000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("Native audit fixture timed out")),
          ms,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const evidenceRoot = resolve(root, "test-results");
  const scratchRoot = resolve(root, ".migration");
  mkdirSync(evidenceRoot, { recursive: true });
  mkdirSync(scratchRoot, { recursive: true });
  const scratch = mkdtempSync(resolve(scratchRoot, "fixed-audit-"));
  const profile = resolve(scratch, "profile");
  const downloadDirectory = resolve(scratch, "downloads");
  mkdirSync(resolve(profile, "Default"), { recursive: true });
  mkdirSync(downloadDirectory, { recursive: true });
  writeFileSync(
    resolve(profile, "Default/Preferences"),
    JSON.stringify({
      download: {
        default_directory: downloadDirectory,
        prompt_for_download: false,
      },
      profile: { default_content_setting_values: { automatic_downloads: 2 } },
    }),
  );
  const extension = resolve(scratch, "extension");
  cpSync(resolve(root, ".output/chrome-mv3"), extension, { recursive: true });
  const manifestPath = resolve(extension, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  assert.equal(manifest.host_permissions, undefined);
  // Only this copy substitutes a host grant for the toolbar activeTab gesture.
  manifest.host_permissions = ["https://avis2.taxes.gov.az/*"];
  writeFileSync(manifestPath, JSON.stringify(manifest));
  const origin = "https://avis2.taxes.gov.az";
  const settings = {
    taskTypes: ["ExamineDoc"],
    allTasks: false,
    maxTasks: 1,
    intervalSeconds: 0.1,
  };
  const first: Task = {
    taskId: "task-1",
    documentId: "doc-1",
    fileId: "file-1",
    title: "First notice",
  };
  const second: Task = {
    taskId: "task-2",
    documentId: "doc-2",
    fileId: "file-2",
    title: "Second notice",
  };
  const pdf = new TextEncoder().encode(pdfDocument());
  const unsigned = zipFixture([
    { name: "unsigned.pdf", body: "%PDF-1.7\nunsigned" },
  ]);
  const traversalName = new TextEncoder().encode("../outside.txt");
  const scenarios: Scenario[] = [
    ...(
      [
        "missing-region",
        "missing-table",
        "missing-tbody",
        "multiple-regions",
        "multiple-tables",
        "multiple-tbodies",
      ] as const
    ).map((tableState) => ({
      name: "primary-data-" + tableState,
      tableState,
      fileName: "notice.pdf",
      body: pdf,
      expectedStartupError: "məlumat hissəsi",
    })),
    ...(
      ["hidden-region", "hidden-tbody", "data-thead", "data-tfoot"] as const
    ).map((tableState) => ({
      name: "primary-data-" + tableState,
      tableState,
      fileName: "notice.pdf",
      body: pdf,
      expectedType: "PDF",
    })),
    ...(["conflicting-status", "conflicting-react-status"] as const).map(
      (tableState) => ({
        name: "primary-data-" + tableState,
        tableState,
        fileName: "notice.pdf",
        body: pdf,
        expectedStartupError:
          tableState === "conflicting-status" ? "fərqli status" : "ziddiyyətli",
      }),
    ),
    ...(["manifest", "retry"] as const).map((busyAt) => ({
      name: "task-busy-after-" + busyAt,
      fileName: "notice.pdf",
      body: pdf,
      busyAt,
      firstFileFailure: busyAt === "retry",
      expectedFileRequests: busyAt === "retry" ? 1 : 0,
      blocked: true,
    })),
    {
      name: "task-busy-in-manifest",
      fileName: "notice.pdf",
      body: pdf,
      attachmentIdentity: { task: { status: "IN_PROGRESS" } },
      expectedFileRequests: 0,
      blocked: true,
    },
    {
      name: "task-busy-in-actions",
      fileName: "notice.pdf",
      body: pdf,
      actionsResponse: { examine: true, task: { status: "IN_PROGRESS" } },
      expectedDownloadsOnFailure: 1,
      blocked: true,
    },
    {
      name: "task-read-during-file",
      fileName: "notice.pdf",
      body: pdf,
      readDuringFile: true,
      expectedFileRequests: 1,
    },
    {
      name: "skip-visibly-busy-task",
      fileName: "notice.pdf",
      body: pdf,
      tasks: [{ ...first, taskStatus: "IN_PROGRESS" }, second],
      expectedSkippedInProgress: 1,
    },
    {
      name: "skip-server-busy-task",
      fileName: "notice.pdf",
      body: pdf,
      statusReplies: [
        { downloaded: false, isRead: false, task: { status: "IN_PROGRESS" } },
      ],
      expectedSkippedInProgress: 1,
    },
    {
      name: "task-busy-before-attachments",
      fileName: "notice.pdf",
      body: pdf,
      statusReplies: [
        { downloaded: false, isRead: false },
        { downloaded: false, isRead: false, task: { status: "IN_PROGRESS" } },
      ],
      blocked: true,
    },
    {
      name: "task-busy-after-file",
      fileName: "notice.pdf",
      body: pdf,
      busyAt: "file",
      blocked: true,
      expectedFileRequests: 1,
    },
    {
      name: "accepted-read-transient-busy",
      fileName: "notice.pdf",
      body: pdf,
      busyDuringConfirmation: true,
      expectedType: "PDF",
    },
    ...(["loading", "busy", "spinner", "multiple"] as const).map(
      (tableState) => ({
        name: "table-lifecycle-" + tableState,
        tableState,
        fileName: "notice.pdf",
        body: pdf,
        expectedStartupError:
          tableState === "multiple" ? "Birdən çox" : "yüklənir",
      }),
    ),
    {
      name: "confirmed-empty-portal-table",
      tableState: "empty",
      tasks: [],
      fileName: "notice.pdf",
      body: pdf,
    },
    ...(["hidden-first", "data-region"] as const).map((tableState) => ({
      name: "primary-table-" + tableState,
      tableState,
      fileName: "notice.pdf",
      body: pdf,
      expectedType: "PDF",
    })),
    {
      name: "source-defined-encrypted-device-headers",
      fileName: "notice.pdf",
      body: pdf,
      expectedType: "PDF",
      deviceInfo: {
        ip: "fixture-enc-ip",
        mac: "fixture-enc-mac",
        userName: "fixture-enc-user",
      },
    },
    {
      name: "file-retry-rechecks-current-privacy",
      fileName: "notice.pdf",
      body: pdf,
      firstFileFailure: true,
      expectedFileRequests: 1,
      refreshedAttachments: [
        { fileId: "file-1", name: "notice.pdf", confidential: true },
      ],
      blocked: true,
    },
    {
      name: "file-retry-rechecks-current-version",
      fileName: "notice.pdf",
      body: pdf,
      firstFileFailure: true,
      expectedFileRequests: 1,
      attachments: [
        { fileId: "file-1", name: "notice.pdf", fileHash: "version-1" },
      ],
      refreshedAttachments: [
        { fileId: "file-1", name: "notice.pdf", fileHash: "version-2" },
      ],
      blocked: true,
    },
    {
      name: "file-retry-unchanged-metadata-succeeds",
      fileName: "notice.pdf",
      body: pdf,
      firstFileFailure: true,
      expectedFileRequests: 2,
      expectedType: "PDF",
    },
    {
      name: "wrong-document-category-in-status",
      fileName: "notice.pdf",
      body: pdf,
      statusReplies: [
        {
          downloaded: true,
          isRead: false,
          document: { documentNumber: "doc-1", category: "OUTGOING" },
        },
      ],
      blocked: true,
    },
    ...["application/pdf", "application/zip", "application/vnd.bdoc-1.0"].map(
      (contentType) => ({
        name: "reject-metadata-mime-" + contentType.split("/")[1],
        fileName: "document.bin",
        body: new TextEncoder().encode("ordinary binary"),
        attachments: [{ fileId: "file-1", name: "document.bin", contentType }],
        blocked: true,
      }),
    ),
    {
      name: "reject-metadata-mime-from-duplicate-alias",
      fileName: "document.bin",
      body: pdf,
      attachments: [
        { fileId: "file-1", name: "document.bin", main: true },
        { fileId: "file-1", contentType: "application/vnd.bdoc-1.0" },
      ],
      blocked: true,
    },
    {
      name: "reject-metadata-mime-change-before-save",
      fileName: "document.bin",
      body: pdf,
      attachments: [{ fileId: "file-1", name: "document.bin" }],
      refreshedAttachments: [
        {
          fileId: "file-1",
          name: "document.bin",
          contentType: "application/pdf",
        },
      ],
      blocked: true,
    },
    {
      name: "reject-malformed-metadata-mime-before-file-request",
      fileName: "document.bin",
      body: pdf,
      attachments: [{ fileId: "file-1", contentType: 42 }],
      blocked: true,
    },
    {
      name: "valid-metadata-pdf-with-generic-name-and-http-type",
      fileName: "document.bin",
      body: pdf,
      attachments: [
        {
          fileId: "file-1",
          name: "document.bin",
          contentType: "application/pdf",
        },
      ],
      expectedType: "PDF",
    },
    {
      name: "valid-metadata-bdoc-with-generic-name-and-http-type",
      fileName: "document.bin",
      body: await signedBdocFixture(),
      attachments: [
        {
          fileId: "file-1",
          name: "document.bin",
          contentType: "application/vnd.bdoc-1.0",
        },
      ],
      expectedType: "BDOC",
    },
    {
      name: "primary-task-table-excludes-side-panel-and-nested-rows",
      fileName: "notice.pdf",
      body: pdf,
      expectedType: "PDF",
      unrelatedRows: true,
    },
    {
      name: "reject-attachment-document-mismatch",
      fileName: "notice.pdf",
      body: pdf,
      attachmentIdentity: { document: { documentNumber: "other-document" } },
      blocked: true,
    },
    {
      name: "reject-refreshed-attachment-task-mismatch-before-save",
      fileName: "notice.pdf",
      body: pdf,
      refreshedAttachmentIdentity: { taskNumber: "other-task" },
      blocked: true,
    },
    {
      name: "reject-read-action-task-mismatch",
      fileName: "notice.pdf",
      body: pdf,
      actionsResponse: { examine: true, task: { taskNumber: "other-task" } },
      blocked: true,
      expectedDownloadsOnFailure: 1,
    },
    ...[
      { name: "false", body: "false" },
      { name: "null", body: "null" },
      { name: "string", body: '"accepted"' },
      { name: "error-array", body: '[{"error":"denied"}]' },
      {
        name: "document-mismatch",
        body: '{"document":{"registerNumber":"other-document"}}',
      },
    ].map(
      ({ name, body }): Scenario => ({
        name: "reject-mutation-" + name,
        fileName: "notice.pdf",
        body: pdf,
        mutationResponse: { body, contentType: "application/json" },
        blocked: true,
        expectedDownloadsOnFailure: 1,
        expectedMutationsOnFailure: 1,
      }),
    ),
    {
      name: "accept-matching-resource-identities",
      fileName: "notice.pdf",
      body: pdf,
      attachmentIdentity: {
        taskNumber: "task-1",
        document: { documentNumber: "doc-1" },
      },
      actionsResponse: {
        examine: true,
        task: { taskNumber: "task-1", type: "ExamineDoc" },
      },
      mutationResponse: {
        body: '{"taskNumber":"task-1","document":{"registerNumber":"doc-1"},"error":false,"errors":[]}',
        contentType: "application/json",
      },
      expectedType: "PDF",
    },
    ...[false, true].map(
      (reactOnly): Scenario => ({
        name: reactOnly
          ? "react-row-owns-child-dom-key"
          : "dom-row-owns-child-dom-key",
        fileName: "notice.pdf",
        body: pdf,
        tasks: [{ ...first, reactOnly, staleDom: true }],
        expectedType: "PDF",
      }),
    ),
    {
      name: "reject-duplicate-status-key",
      fileName: "notice.pdf",
      body: pdf,
      statusBody: new TextEncoder().encode(
        '{"downloaded":false,"isRead":true,"isRead":false}',
      ),
      blocked: true,
    },
    {
      name: "reject-duplicate-mutation-error-key",
      fileName: "notice.pdf",
      body: pdf,
      mutationResponse: {
        body: '{"error":"denied","error":false}',
        contentType: "application/json",
      },
      blocked: true,
      expectedDownloadsOnFailure: 1,
      expectedMutationsOnFailure: 1,
    },
    {
      name: "reject-html-with-binary-mime",
      fileName: "download.bin",
      body: new TextEncoder().encode(
        "<!doctype html><html><body>Login</body></html>",
      ),
      blocked: true,
    },
    {
      name: "reject-xhtml-instead-of-file",
      fileName: "download.bin",
      body: new TextEncoder().encode(
        '<html xmlns="http://www.w3.org/1999/xhtml"/>',
      ),
      contentType: "application/xhtml+xml",
      blocked: true,
    },
    {
      name: "reject-json-error-with-binary-mime",
      fileName: "download.bin",
      body: new TextEncoder().encode(
        '{"applicationErrorCode":"DOCUMENT_LOOK_PERMISSION"}',
      ),
      blocked: true,
    },
    {
      name: "windows-reserved-download-name",
      fileName: "CON.pdf",
      body: pdf,
      expectedType: "PDF",
      expectedFileName: "_CON.pdf",
    },
    {
      name: "unicode-download-byte-limit",
      fileName: "ə".repeat(180) + ".pdf",
      body: pdf,
      expectedType: "PDF",
      expectedFileName: "ə".repeat(118) + ".pdf",
    },
    {
      name: "large-status-json-without-regex-stack-overflow",
      fileName: "notice.pdf",
      body: pdf,
      statusReplies: [
        {
          downloaded: false,
          isRead: false,
          details: "x".repeat(8 * 1024 * 1024),
        },
      ],
      expectedType: "PDF",
    },
    {
      name: "reject-language-tagged-unsigned-container",
      fileName: "download.bin",
      body: pdf,
      headers: {
        "content-disposition": "attachment; filename*=UTF-8'az'unsigned.adoc",
      },
      blocked: true,
    },
    {
      name: "reject-stronger-fallback-container-name",
      fileName: "download.bin",
      body: pdf,
      headers: {
        "content-disposition":
          "attachment; filename=\"unsigned.adoc\"; filename*=UTF-8''download.bin",
      },
      blocked: true,
    },
    {
      name: "reject-duplicate-http-file-name",
      fileName: "download.bin",
      body: pdf,
      headers: {
        "content-disposition":
          "attachment; filename=download.bin; filename=unsigned.adoc",
      },
      blocked: true,
    },
    {
      name: "reject-undecodable-http-file-name",
      fileName: "download.bin",
      body: pdf,
      headers: {
        "content-disposition":
          "attachment; filename*=UTF-8''bad%FF.adoc; filename=download.bin",
      },
      blocked: true,
    },
    {
      name: "reject-malformed-utf8-json",
      fileName: "notice.pdf",
      body: pdf,
      statusBody: Uint8Array.from([
        ...new TextEncoder().encode(
          '{"downloaded":false,"isRead":false,"note":"',
        ),
        0xff,
        ...new TextEncoder().encode('"}'),
      ]),
      blocked: true,
    },
    {
      name: "reject-transient-login-in-another-tab",
      fileName: "notice.pdf",
      body: pdf,
      transientSessionDuringFile: true,
      blocked: true,
    },
    {
      name: "reject-storage-session-switch",
      fileName: "notice.pdf",
      body: pdf,
      changeStorageSessionDuringFile: true,
      blocked: true,
    },
    {
      name: "reject-traversal-zip",
      fileName: "paths.zip",
      body: zipFixture([{ name: "../outside.txt", body: "payload" }]),
      blocked: true,
    },
    {
      name: "reject-unicode-hidden-traversal-zip",
      fileName: "unicode-paths.zip",
      body: zipFixture([
        {
          name: "../outside.txt",
          rawName: traversalName,
          flags: 0,
          extra: unicodePathExtra(traversalName, "safe.txt"),
          body: "payload",
        },
      ]),
      blocked: true,
    },
    {
      name: "reject-unsigned-signature-directory-payload",
      fileName: "unsigned-metadata.bdoc",
      body: await signedBdocFixture({
        extraFiles: [
          {
            name: "META-INF/signature-uploads/unsigned.xml",
            body: "unsigned payload",
          },
        ],
      }),
      blocked: true,
    },
    {
      name: "reject-unsigned-directory-bdoc",
      fileName: "directory.bdoc",
      body: await signedBdocFixture({
        extraFiles: [{ name: "unsigned.pdf/", body: "unsigned payload" }],
      }),
      blocked: true,
    },
    {
      name: "reject-deep-signature-xml",
      fileName: "deep.bdoc",
      body: await signedBdocFixture({
        transformXml: (xml) =>
          xml.replace(
            "</Signature>",
            "<Object>".repeat(70) + "</Object>".repeat(70) + "</Signature>",
          ),
      }),
      blocked: true,
    },
    {
      name: "reject-dtd-signature-xml",
      fileName: "dtd.bdoc",
      body: await signedBdocFixture({
        transformXml: (xml) =>
          '<!DOCTYPE Signature [<!ENTITY x "payload">]>' + xml,
      }),
      blocked: true,
    },
    {
      name: "download-survives-spa-navigation",
      fileName: "notice.pdf",
      body: pdf,
      navigateDuringFile: true,
      expectedType: "PDF",
    },
    {
      name: "reject-confidential-duplicate-public-main",
      fileName: "notice.pdf",
      body: pdf,
      attachments: [
        { fileId: "file-1", name: "notice.pdf", main: true },
        { fileId: "file-1", name: "private.pdf", isConfidential: true },
      ],
      blocked: true,
    },
    {
      name: "reject-confidential-duplicate-private-first",
      fileName: "notice.pdf",
      body: pdf,
      attachments: [
        { fileId: "file-1", name: "private.pdf", confidential: true },
        { fileId: "file-1", name: "notice.pdf", main: true },
      ],
      blocked: true,
    },
    {
      name: "reject-contradictory-status-aliases",
      fileName: "notice.pdf",
      body: pdf,
      statusReplies: [{ downloaded: true, isDownloaded: false, isRead: false }],
      blocked: true,
    },
    {
      name: "reject-revoked-download-before-read",
      fileName: "notice.pdf",
      body: pdf,
      revokeAfterActions: true,
      expectedDownloadsOnFailure: 1,
      blocked: true,
    },
    {
      name: "visible-row-limit",
      fileName: "notice.pdf",
      body: pdf,
      tasks: [{ ...first, hidden: true }, second],
      expectedTask: "task-2",
      expectedType: "PDF",
    },
    {
      name: "mixed-react-dom-order",
      fileName: "notice.pdf",
      body: pdf,
      tasks: [{ ...first, reactOnly: true }, second],
      expectedTask: "task-1",
      expectedType: "PDF",
    },
    ...(["props", "fiber", "child"] as const).map((staleReact) => ({
      name: "current-dom-row-with-stale-react-" + staleReact,
      fileName: "notice.pdf",
      body: pdf,
      tasks: [{ ...first, staleReact }],
      expectedTask: "task-1",
      expectedType: "PDF",
    })),
    {
      name: "current-react-row-with-stale-child",
      fileName: "notice.pdf",
      body: pdf,
      tasks: [{ ...first, reactOnly: true, staleReact: "child" }],
      expectedTask: "task-1",
      expectedType: "PDF",
    },
    {
      name: "reject-long-unsigned-bdoc",
      fileName: "n".repeat(246) + ".bdoc",
      body: unsigned,
      blocked: true,
    },
    {
      name: "reject-trailing-adoc-dot",
      fileName: "unsigned.adoc.",
      body: unsigned,
      blocked: true,
    },
    {
      name: "reject-zip-as-pdf",
      fileName: "notice.pdf",
      body: unsigned,
      blocked: true,
    },
    {
      name: "verified-bdoc-with-pdf-name",
      fileName: "attachment.pdf",
      body: await signedBdocFixture(),
      expectedType: "BDOC",
    },
    {
      name: "reject-invalid-bdoc-with-pdf-name",
      fileName: "attachment.pdf",
      body: await signedBdocFixture({ corruptSignature: true }),
      blocked: true,
    },
    {
      name: "reject-partial-206",
      fileName: "notice.pdf",
      body: new TextEncoder().encode("%PDF-1.7\nfragment"),
      status: 206,
      headers: { "content-range": "bytes 0-16/100000" },
      blocked: true,
    },
    {
      name: "reject-missing-descriptor",
      fileName: "bad.zip",
      body: zipFixture([
        { name: "file.txt", body: "payload", flags: 8, omitDescriptor: true },
      ]),
      blocked: true,
    },
    {
      name: "valid-signed-long-name",
      fileName: "n".repeat(246) + ".bdoc",
      body: await signedBdocFixture(),
      expectedType: "BDOC",
    },
    {
      name: "valid-sha256-reference",
      fileName: "sha256.bdoc",
      body: await signedBdocFixture({
        digestAlgorithm: "http://www.w3.org/2001/04/xmlenc#sha256",
      }),
      expectedType: "BDOC",
    },
    {
      name: "valid-cp437",
      fileName: "cp437.zip",
      body: zipFixture([
        {
          name: "é.txt",
          rawName: new Uint8Array([0x82, 46, 116, 120, 116]),
          flags: 0,
          body: "one",
        },
        {
          name: "ü.txt",
          rawName: new Uint8Array([0x81, 46, 116, 120, 116]),
          flags: 0,
          body: "two",
        },
      ]),
      expectedType: "ZIP",
    },
    {
      name: "valid-data-descriptor",
      fileName: "descriptor.zip",
      body: zipFixture([
        { name: "file.txt", body: "payload", flags: 8, method: 8 },
      ]),
      expectedType: "ZIP",
    },
    {
      name: "large-status-json",
      fileName: "notice.pdf",
      body: pdf,
      statusReplies: [
        {
          downloaded: false,
          isRead: false,
          details: "x".repeat(2 * 1024 * 1024 + 1),
        },
      ],
      expectedType: "PDF",
    },
    {
      name: "large-attachment-list-json",
      fileName: "notice.pdf",
      body: pdf,
      attachments: [
        {
          fileId: "file-1",
          name: "notice.pdf",
          details: "x".repeat(2 * 1024 * 1024 + 1),
        },
      ],
      expectedType: "PDF",
    },
    {
      name: "attachment-added-before-read",
      fileName: "notice.pdf",
      body: pdf,
      refreshedAttachments: [
        { fileId: "file-1", name: "notice.pdf" },
        { fileId: "new-file", name: "new.pdf" },
      ],
      blocked: true,
      expectedDownloadsOnFailure: 1,
      refreshAfterAttachmentCall: 2,
    },
    {
      name: "attachment-became-confidential-before-read",
      fileName: "notice.pdf",
      body: pdf,
      refreshedAttachments: [
        { fileId: "file-1", name: "notice.pdf", confidential: true },
      ],
      blocked: true,
      expectedDownloadsOnFailure: 1,
      refreshAfterAttachmentCall: 2,
    },
    {
      name: "attachment-became-confidential-during-file",
      fileName: "notice.pdf",
      body: pdf,
      refreshedAttachments: [
        { fileId: "file-1", name: "notice.pdf", confidential: true },
      ],
      blocked: true,
    },
    {
      name: "next-attachment-became-confidential",
      fileName: "notice.pdf",
      body: pdf,
      attachments: [
        { fileId: "file-1", name: "notice.pdf", main: true },
        { fileId: "file-2", name: "extra.pdf" },
      ],
      refreshedAttachments: [
        { fileId: "file-1", name: "notice.pdf", main: true },
        { fileId: "file-2", name: "extra.pdf", confidential: true },
      ],
      refreshAfterAttachmentCall: 2,
      expectedDownloadsOnFailure: 1,
      blocked: true,
    },
    {
      name: "reject-mime-pdf-with-generic-name",
      fileName: "notice.bin",
      contentType: "application/pdf",
      body: new TextEncoder().encode("broken binary"),
      blocked: true,
    },
    {
      name: "reject-disposition-signed-file-with-generic-name",
      fileName: "notice.bin",
      headers: { "content-disposition": "attachment; filename=signed.adoc" },
      body: pdf,
      blocked: true,
    },
    {
      name: "reject-duplicate-signed-file-alias",
      fileName: "notice.pdf",
      body: pdf,
      attachments: [
        { fileId: "file-1", name: "notice.pdf", main: true },
        { fileId: "file-1", name: "signed.adoc" },
      ],
      blocked: true,
    },
    {
      name: "mutation-http-200-with-business-error",
      fileName: "notice.pdf",
      body: pdf,
      mutationResponse: {
        body: '{"errors":[{"code":"denied"}]}',
        contentType: "application/json",
      },
      blocked: true,
      expectedDownloadsOnFailure: 1,
      expectedMutationsOnFailure: 1,
    },
    {
      name: "mutation-http-200-with-invalid-json",
      fileName: "notice.pdf",
      body: pdf,
      mutationResponse: { body: "{broken", contentType: "application/json" },
      blocked: true,
      expectedDownloadsOnFailure: 1,
      expectedMutationsOnFailure: 1,
    },
    {
      name: "mutation-with-partial-http-206",
      fileName: "notice.pdf",
      body: pdf,
      mutationResponse: {
        status: 206,
        body: "{}",
        contentType: "application/json",
      },
      blocked: true,
      expectedDownloadsOnFailure: 1,
      expectedMutationsOnFailure: 1,
    },
    {
      name: "mutation-with-content-range",
      fileName: "notice.pdf",
      body: pdf,
      mutationResponse: {
        body: "{}",
        contentType: "application/json",
        headers: { "content-range": "bytes 0-1/100" },
      },
      blocked: true,
      expectedDownloadsOnFailure: 1,
      expectedMutationsOnFailure: 1,
    },
    {
      name: "mutation-with-source-defined-application-error",
      fileName: "notice.pdf",
      body: pdf,
      mutationResponse: {
        body: '{"applicationErrorCode":"DOCUMENT_LOOK_PERMISSION"}',
        contentType: "application/json",
      },
      blocked: true,
      expectedDownloadsOnFailure: 1,
      expectedMutationsOnFailure: 1,
    },
    {
      name: "session-switch-during-file",
      fileName: "notice.pdf",
      body: pdf,
      changeSessionDuringFile: true,
      blocked: true,
    },
    {
      name: "wrong-task-identity-in-status",
      fileName: "notice.pdf",
      body: pdf,
      statusReplies: [
        { downloaded: true, isRead: false, taskNumber: "another-task" },
      ],
      blocked: true,
    },
  ];
  let selected = scenarios[0]!;
  let tasks: Task[] = [first];
  const downloaded = new Set<string>();
  const read = new Set<string>();
  const requests: { method: string; path: string; referer?: string }[] = [];
  const errors: string[] = [];
  const results: unknown[] = [];
  const timings: {
    scenario: string;
    elapsedMs: number;
    fileBytes: number;
    jsonFixtureBytes: number;
  }[] = [];
  let holdStatus = false;
  let statusCalls = 0;
  const busyTasks = new Set<string>();
  const requestedActions = new Set<string>();
  let confirmationBusyDelivered = false;
  const attachmentCalls = new Map<string, number>();
  let statusReached = gate();
  let statusGate = gate();
  let context: BrowserContext | undefined;
  try {
    context = await chromium.launchPersistentContext(profile, {
      executablePath:
        process.env.AVIS_CHROMIUM_EXECUTABLE ?? chromium.executablePath(),
      channel: "chromium",
      headless: true,
      acceptDownloads: true,
      downloadsPath: downloadDirectory,
      args: [
        "--disable-extensions-except=" + extension,
        "--load-extension=" + extension,
      ],
    });
    context.on("weberror", (error) => errors.push(error.error().message));
    await context.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.protocol === "chrome-extension:") return route.continue();
      assert.equal(url.origin, origin, "Live external requests are disabled");
      if (url.pathname === "/member/tasks")
        return route.fulfill({
          contentType: "text/html",
          body: '<!doctype html><html><head><title>Fixed audit fixture</title></head><body><div data-testid="task-table"><table><tbody></tbody></table></div></body></html>',
        });
      if (url.pathname === "/favicon.ico")
        return route.fulfill({ status: 204 });
      const headerRequestId = request.headers()["x-request-id"];
      const storedRequestId: unknown = await portal.evaluate(() =>
        JSON.parse(localStorage.getItem("X-Request-Id") ?? "null"),
      );
      assert.equal(typeof storedRequestId, "string");
      assert.equal(storedRequestId, headerRequestId);
      assert.equal(request.headers().accepts, "application/json");
      if (selected.deviceInfo) {
        assert.equal(
          request.headers()["x-enc-client-ip"],
          selected.deviceInfo.ip,
        );
        assert.equal(
          request.headers()["x-enc-client-mac"],
          selected.deviceInfo.mac,
        );
        assert.equal(
          request.headers()["x-enc-client-username"],
          selected.deviceInfo.userName,
        );
      }
      requests.push({
        method: request.method(),
        path: url.pathname + url.search,
        referer: request.headers().referer,
      });
      for (const task of tasks) {
        if (
          url.pathname ===
          `/api/karg/public/v1/examineDoc/${task.taskId}/actions`
        ) {
          requestedActions.add(task.taskId);
          return route.fulfill({
            json: selected.actionsResponse ?? { examine: true },
          });
        }
        if (
          url.pathname ===
          `/api/karg/public/v1/incoming/tasks/exec/${task.taskId}/readTaskInfo`
        ) {
          ++statusCalls;
          if (holdStatus && statusCalls === 5) {
            statusReached.resolve();
            await statusGate.promise;
          }
          if (selected.statusBody)
            return route.fulfill({
              contentType: "application/json",
              body: Buffer.from(selected.statusBody),
            });
          if (
            selected.busyDuringConfirmation &&
            read.has(task.taskId) &&
            !confirmationBusyDelivered
          ) {
            confirmationBusyDelivered = true;
            return route.fulfill({
              json: {
                downloaded: true,
                isRead: false,
                task: { status: "IN_PROGRESS" },
              },
            });
          }
          if (busyTasks.has(task.taskId))
            return route.fulfill({
              json: {
                downloaded: downloaded.has(task.taskId),
                isRead: false,
                task: { status: "IN_PROGRESS" },
              },
            });
          if (selected.revokeAfterActions && requestedActions.has(task.taskId))
            return route.fulfill({
              json: { downloaded: false, isRead: false },
            });
          return route.fulfill({
            json: selected.statusReplies?.[statusCalls - 1] ?? {
              downloaded: downloaded.has(task.taskId),
              isRead: read.has(task.taskId),
            },
          });
        }
        if (
          url.pathname ===
          `/api/karg/public/v1/incoming/documents/${task.documentId}/attachmentFiles`
        ) {
          const calls = (attachmentCalls.get(task.taskId) ?? 0) + 1;
          attachmentCalls.set(task.taskId, calls);
          if (selected.busyAt === "manifest") busyTasks.add(task.taskId);
          return route.fulfill({
            json: {
              ...selected.attachmentIdentity,
              ...(calls > (selected.refreshAfterAttachmentCall ?? 1)
                ? selected.refreshedAttachmentIdentity
                : undefined),
              attachmentFiles: (calls >
              (selected.refreshAfterAttachmentCall ?? 1)
                ? selected.refreshedAttachments
                : undefined) ??
                selected.attachments ?? [
                  { fileId: task.fileId, name: selected.fileName },
                ],
            },
          });
        }
        if (
          url.pathname === "/api/file-storage/public/v2/file" &&
          url.searchParams.get("fileId") === task.fileId
        ) {
          if (selected.busyAt === "file" || selected.busyAt === "retry")
            busyTasks.add(task.taskId);
          if (selected.readDuringFile) read.add(task.taskId);
          if (
            selected.firstFileFailure &&
            requests.filter((entry) => entry.path === url.pathname + url.search)
              .length === 1
          )
            return route.fulfill({
              status: 503,
              body: "fixture transient error",
            });
          if (selected.navigateDuringFile)
            await portal.evaluate(() =>
              history.pushState({}, "", "/member/home"),
            );
          if (selected.changeSessionDuringFile)
            await portal.evaluate(() =>
              localStorage.setItem(
                "aztax-jwt",
                "eyJvdGhlcg.eyJvdGhlcg.c2lnbmF0dXJl",
              ),
            );
          if (selected.changeStorageSessionDuringFile)
            await portal.evaluate(() =>
              localStorage.setItem("session-id", "other-login"),
            );
          if (selected.transientSessionDuringFile) {
            await portal.evaluate(() => {
              document.body.dataset.sessionObserved = "false";
              window.addEventListener(
                "storage",
                () => {
                  document.body.dataset.sessionObserved = "true";
                },
                { once: true },
              );
            });
            const otherTab = await portal.context().newPage();
            try {
              await otherTab.goto(origin + "/member/tasks");
              await otherTab.evaluate(() => {
                const original = localStorage.getItem("aztax-jwt")!;
                localStorage.setItem(
                  "aztax-jwt",
                  "eyJvdGhlcg.eyJvdGhlcg.c2lnbmF0dXJl",
                );
                localStorage.setItem("aztax-jwt", original);
              });
              await portal.waitForFunction(
                () => document.body.dataset.sessionObserved === "true",
              );
            } finally {
              await otherTab.close();
            }
          }
          downloaded.add(task.taskId);
          return route.fulfill({
            status: selected.status ?? 200,
            headers: selected.headers,
            contentType: selected.contentType ?? "application/octet-stream",
            body: Buffer.from(selected.body),
          });
        }
        if (
          request.method() === "POST" &&
          url.pathname ===
            `/api/karg/public/v1/incoming/tasks/exec/${task.taskId}/markAsRead`
        ) {
          if (selected.mutationResponse) {
            if (!selected.blocked) read.add(task.taskId);
            return route.fulfill(selected.mutationResponse);
          }
          read.add(task.taskId);
          return route.fulfill({ status: 204 });
        }
      }
      throw new Error(
        "Unexpected fixture request: " + request.method() + " " + url.pathname,
      );
    });
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker"));
    const browserDownloads = () =>
      worker.evaluate(async () =>
        (await chrome.downloads.search({})).sort((a, b) => a.id - b.id),
      );
    const extensionId = new URL(worker.url()).host;
    const portal = await context.newPage();
    const downloadPolicy = await context.newCDPSession(portal);
    await downloadPolicy.send("Browser.setDownloadBehavior", {
      behavior: "default",
      eventsEnabled: true,
    });
    await portal.goto(origin + "/member/tasks");
    const preparePortal = () =>
      portal.evaluate(() => {
        localStorage.setItem("aztax-jwt", "eyJ0ZXN0.eyJ0ZXN0.c2lnbmF0dXJl");
        localStorage.setItem("session-id", "native-fixture-login");
        localStorage.removeItem("device-info");
      });
    await preparePortal();
    const targetTabId = await worker.evaluate(
      async () =>
        (await chrome.tabs.query({})).find(
          (tab) => tab.url === "https://avis2.taxes.gov.az/member/tasks",
        )?.id,
    );
    assert(targetTabId);
    await worker.evaluate(
      (settings) => chrome.storage.local.set({ avisSettings: settings }),
      settings,
    );
    const control = await context.newPage();
    await control.goto(
      `chrome-extension://${extensionId}/dashboard.html?targetTabId=${targetTabId}`,
    );
    await control.getByRole("button", { name: /Emalı başlat/ }).waitFor();
    await control.waitForFunction(
      () =>
        !(document.querySelector(".button-primary") as HTMLButtonElement)
          .disabled,
    );
    // Production React event lifetimes: exercise each control repeatedly.
    for (let index = 0; index < 3; index++) {
      await control.locator(".all-option input").check();
      await control.locator(".all-option input").uncheck();
      await control.locator("#max-tasks").fill(String(index + 2));
      await control.locator("#interval").fill(String((index + 1) / 10));
    }
    await control.locator("#max-tasks").fill("1");
    await control.locator("#interval").fill("0.1");
    await control
      .getByRole("button", { name: "Parametrləri yadda saxla" })
      .click();
    await control
      .getByText("Parametrlər yadda saxlandı.", { exact: true })
      .waitFor();
    assert.equal(await control.locator("input").count(), 7);
    assert.deepEqual(
      await worker.evaluate(
        async () =>
          (await chrome.storage.local.get("avisSettings")).avisSettings,
      ),
      settings,
    );
    results.push({
      scenario: "production-dashboard-controls",
      controlsSurvived: ["allTasks", "maxTasks", "interval"],
      persistedSettings: settings,
    });

    const reset = async (scenario: Scenario) => {
      selected = scenario;
      tasks = scenario.tasks ?? [first];
      downloaded.clear();
      read.clear();
      requests.length = 0;
      statusCalls = 0;
      busyTasks.clear();
      requestedActions.clear();
      confirmationBusyDelivered = false;
      attachmentCalls.clear();
      holdStatus = false;
      await preparePortal();
      await portal.evaluate(
        ({ tasks, unrelatedRows, tableState, deviceInfo }) => {
          history.replaceState({}, "", "/member/tasks");
          // Match S02124 and the four captured MHTML tables, including the
          // separate header and data regions; reset synthetic DOM per case.
          document.body.innerHTML =
            '<div class="vis-table" data-testid="task-table"><div class="vis-table-header"><table><thead></thead></table></div><div class="vis-table-body"><table><tbody></tbody></table></div></div>';
          if (deviceInfo)
            localStorage.setItem("device-info", JSON.stringify(deviceInfo));
          const tbody = document.querySelector(
            '[data-testid="task-table"] tbody',
          )!;
          tbody.replaceChildren();
          for (const task of tasks) {
            const row = document.createElement("tr");
            row.hidden = task.hidden ?? false;
            const key = `ExamineDoc#${task.documentId}#${task.taskId}#${task.taskStatus ?? "NEW"}`;
            if (task.reactOnly)
              Object.assign(row, { __reactProps$audit: { rowKey: key } });
            else row.setAttribute("data-row-key", key);
            const cell = document.createElement("td");
            cell.setAttribute("data-testid", "name-" + task.taskId);
            cell.textContent = task.title;
            const stale = "ExamineDoc#old-document#old-task#NEW";
            if (task.staleReact === "props")
              Object.assign(row, { __reactProps$old: { rowKey: stale } });
            if (task.staleReact === "fiber")
              Object.assign(row, {
                __reactFiber$old: { memoizedProps: { recordKey: stale } },
              });
            if (task.staleReact === "child") {
              const child = document.createElement("span");
              child.setAttribute("data-testid", "row-stale-child");
              Object.assign(child, { __reactProps$old: { recordKey: stale } });
              cell.appendChild(child);
            }
            if (task.staleDom) {
              const child = document.createElement("span");
              child.setAttribute(
                "data-row-key",
                `ExamineDoc#old-document#${task.taskId}#NEW`,
              );
              cell.appendChild(child);
            }
            row.appendChild(cell);
            tbody.appendChild(row);
          }
          const primary = document.querySelector<HTMLElement>(
            '[data-testid="task-table"]',
          )!;
          if (tableState === "loading" || tableState === "spinner") {
            const spin = document.createElement("div");
            spin.className = "vis-spin-nested-loading";
            primary.replaceWith(spin);
            const container = document.createElement("div");
            container.className =
              "vis-spin-container" +
              (tableState === "loading" ? " vis-spin-blur" : "");
            container.append(primary);
            spin.append(container);
            if (tableState === "spinner")
              spin.insertAdjacentHTML(
                "afterbegin",
                '<div><div class="vis-spin vis-spin-spinning">Loading</div></div>',
              );
          } else if (tableState === "busy") {
            primary.setAttribute("aria-busy", "true");
          } else if (tableState === "empty") {
            primary.classList.add("vis-table-empty");
            tbody.innerHTML =
              '<tr class="vis-table-placeholder"><td><div class="vis-empty">No tasks</div></td></tr>';
          } else if (
            tableState === "hidden-first" ||
            tableState === "multiple"
          ) {
            primary.insertAdjacentHTML(
              tableState === "hidden-first" ? "beforebegin" : "afterend",
              `<div ${tableState === "hidden-first" ? "hidden" : ""} data-testid="task-table"><table><tr data-row-key="ExamineDoc#other-doc#other-task#NEW"><td>Other view</td></tr></table></div>`,
            );
          } else if (tableState === "data-region") {
            primary.querySelector(".vis-table-header table")!.innerHTML =
              '<tr data-row-key="ExamineDoc#other-doc#other-task#NEW"><td>Header widget</td></tr>';
          } else if (tableState === "missing-region") {
            primary.querySelector(".vis-table-body")!.className =
              "vis-table-header";
          } else if (tableState === "missing-table") {
            primary.querySelector(".vis-table-body")!.innerHTML =
              '<div data-row-key="ExamineDoc#doc-1#task-1#NEW">Task</div>';
          } else if (tableState === "missing-tbody") {
            primary.querySelector(".vis-table-body table")!.innerHTML =
              '<thead><tr data-row-key="ExamineDoc#doc-1#task-1#NEW"><th>Header widget</th></tr></thead>';
          } else if (
            tableState === "multiple-regions" ||
            tableState === "hidden-region"
          ) {
            primary.insertAdjacentHTML(
              "afterbegin",
              `<div ${tableState === "hidden-region" ? "hidden" : ""} class="vis-table-content"><table><tbody><tr data-row-key="ExamineDoc#other-doc#other-task#NEW"><td>Other region</td></tr></tbody></table></div>`,
            );
          } else if (tableState === "multiple-tables") {
            primary
              .querySelector(".vis-table-body")!
              .insertAdjacentHTML(
                "beforeend",
                '<table><tr data-row-key="ExamineDoc#other-doc#other-task#NEW"><td>Other table</td></tr></table>',
              );
          } else if (
            tableState === "multiple-tbodies" ||
            tableState === "hidden-tbody"
          ) {
            primary
              .querySelector(".vis-table-body table")!
              .insertAdjacentHTML(
                "beforeend",
                `<tbody ${tableState === "hidden-tbody" ? "hidden" : ""}><tr data-row-key="ExamineDoc#other-doc#other-task#NEW"><td>Stale body</td></tr></tbody>`,
              );
          } else if (tableState === "conflicting-status") {
            const duplicate = tbody.firstElementChild!.cloneNode(
              true,
            ) as HTMLElement;
            duplicate.setAttribute(
              "data-row-key",
              "ExamineDoc#doc-1#task-1#IN_PROGRESS",
            );
            tbody.append(duplicate);
          } else if (tableState === "conflicting-react-status") {
            const row = tbody.firstElementChild!;
            row.removeAttribute("data-row-key");
            Object.assign(row, {
              __reactProps$audit: {
                rowKey: "ExamineDoc#doc-1#task-1#NEW",
                recordKey: "ExamineDoc#doc-1#task-1#IN_PROGRESS",
              },
            });
          } else if (
            tableState === "data-thead" ||
            tableState === "data-tfoot"
          ) {
            const section = tableState === "data-thead" ? "thead" : "tfoot";
            primary
              .querySelector(".vis-table-body table")!
              .insertAdjacentHTML(
                "afterbegin",
                `<${section}><tr data-row-key="ExamineDoc#other-doc#other-task#NEW"><td>Widget</td></tr></${section}>`,
              );
          }
          if (unrelatedRows) {
            const root = document.querySelector('[data-testid="task-table"]')!;
            root.insertAdjacentHTML(
              "beforebegin",
              '<table data-audit-unrelated><tbody><tr data-row-key="ExamineDoc#outside-doc#outside-task#NEW"><td>Side panel</td></tr></tbody></table>',
            );
            tbody
              .querySelector("td")!
              .insertAdjacentHTML(
                "beforeend",
                '<table><tbody><tr data-row-key="IntDocExamine#nested-doc#nested-task#NEW"><td>Nested history</td></tr></tbody></table>',
              );
          }
          window.__AVIS_V11_RUN__ = undefined;
        },
        {
          tasks,
          unrelatedRows: scenario.unrelatedRows,
          tableState: scenario.tableState,
          deviceInfo: scenario.deviceInfo,
        },
      );
    };
    const start = () =>
      control.evaluate(
        ({ targetTabId, settings }) =>
          chrome.runtime.sendMessage({
            type: "portal/start",
            targetTabId,
            settings,
          }),
        { targetTabId, settings },
      );
    const completed = async (): Promise<EngineRun> => {
      await portal.waitForFunction(
        () =>
          window.__AVIS_EXTENSION_RUNNING__ === false &&
          Boolean(window.__AVIS_V11_RUN__),
        undefined,
        { timeout: 20_000 },
      );
      const run = await portal.evaluate(() => window.__AVIS_V11_RUN__);
      assert(run);
      return run;
    };
    const stopped = async () => {
      try {
        await portal.waitForFunction(
          () =>
            window.__AVIS_EXTENSION_STOP__ === true ||
            // A fast stop can finish and clear the transient flag before
            // Playwright polls; the completed run preserves the outcome.
            (window.__AVIS_EXTENSION_RUNNING__ === false &&
              window.__AVIS_V11_RUN__?.summary.outcome === "stopped"),
        );
      } catch (error) {
        writeFileSync(
          resolve(evidenceRoot, "browser-control-failure.json"),
          JSON.stringify(
            {
              completedScenarioCount: results.length,
              portal: await portal.evaluate(() => ({
                running: window.__AVIS_EXTENSION_RUNNING__,
                stop: window.__AVIS_EXTENSION_STOP__,
                state: window.__AVIS_EXTENSION_STATE__,
                summary: window.__AVIS_V11_RUN__?.summary,
              })),
              panel: await control.locator("body").textContent(),
            },
            null,
            2,
          ),
        );
        throw error;
      }
    };
    const instrument = (mode: "navigation" | "slow-status") =>
      worker.evaluate((mode) => {
        const globals = globalThis as AuditWorkerGlobal;
        const api = globals.browser?.runtime?.id ? globals.browser : chrome;
        const original = api.scripting.executeScript;
        const originalSearch = api.downloads.search;
        const execute = original as unknown as (injection: {
          files?: string[];
          args?: unknown[];
        }) => Promise<unknown[]>;
        let reached!: () => void;
        let release!: () => void;
        let held = false;
        const gate = new Promise<void>((resolve) => {
          release = resolve;
        });
        const state = {
          reached: new Promise<void>((resolve) => {
            reached = resolve;
          }),
          release: () => release(),
          restore: () => {
            api.scripting.executeScript = original;
            api.downloads.search = originalSearch;
          },
          active: 0,
          peak: 0,
          completed: 0,
        };
        globals.__avisNativeAudit = state;
        if (mode === "slow-status") {
          // Keep the run in its bounded native-download wait, so this panel
          // polling test is independent of the shorter HTTP timeout. Real
          // disk completion is tested by the unmodified download scenarios.
          const search = originalSearch as unknown as (
            query: chrome.downloads.DownloadQuery,
          ) => Promise<chrome.downloads.DownloadItem[]>;
          api.downloads.search = (async (
            query: chrome.downloads.DownloadQuery,
          ) => {
            const items = await search.call(api.downloads, query);
            reached();
            return items.map((item) => ({ ...item, state: "in_progress" }));
          }) as typeof chrome.downloads.search;
        }
        api.scripting.executeScript = (async (injection: {
          files?: string[];
          args?: unknown[];
        }) => {
          if (
            mode === "navigation" &&
            !held &&
            injection.files?.includes("/console.js")
          ) {
            held = true;
            reached();
            await gate;
          }
          const slow =
            mode === "slow-status" && !injection.files && !injection.args;
          if (slow) {
            ++state.active;
            state.peak = Math.max(state.peak, state.active);
            await new Promise((resolve) => setTimeout(resolve, 1800));
          }
          try {
            return await execute.call(api.scripting, injection);
          } finally {
            if (slow) {
              --state.active;
              ++state.completed;
            }
          }
        }) as unknown as typeof chrome.scripting.executeScript;
      }, mode);
    for (const scenario of scenarios) {
      await reset(scenario);
      const beforeDownloads = (await browserDownloads()).length;
      const started = performance.now();
      const launch = await start();
      if (scenario.expectedStartupError) {
        assert.equal(launch.ok, false, scenario.name);
        assert(String(launch.error).includes(scenario.expectedStartupError));
        assert.equal(requests.length, 0, scenario.name);
        assert.equal((await browserDownloads()).length, beforeDownloads);
        assert.equal(
          await portal.evaluate(() => window.__AVIS_EXTENSION_RUNNING__),
          false,
        );
        results.push({ scenario: scenario.name, launchRejected: true });
        continue;
      }
      assert.equal(launch.ok, true, scenario.name);
      const run = await completed();
      timings.push({
        scenario: scenario.name,
        elapsedMs: performance.now() - started,
        fileBytes: scenario.body.byteLength,
        jsonFixtureBytes: Buffer.byteLength(
          JSON.stringify({
            status: scenario.statusReplies,
            attachments: scenario.attachments,
          }),
        ),
      });
      if (scenario.tableState === "empty") {
        assert.equal(run.summary.outcome, "success");
        assert.equal(run.summary.processedTasks, 0);
        assert.equal(requests.length, 0);
        assert.equal((await browserDownloads()).length, beforeDownloads);
        results.push({ scenario: scenario.name, summary: run.summary });
        continue;
      }
      if (scenario.expectedSkippedInProgress !== undefined) {
        assert.equal(run.summary.outcome, "success", scenario.name);
        assert.equal(
          run.summary.skippedInProgress,
          scenario.expectedSkippedInProgress,
          scenario.name,
        );
        assert.equal(run.summary.processedTasks, 0, scenario.name);
        assert.equal(
          requests.length,
          scenario.name === "skip-server-busy-task" ? 1 : 0,
          scenario.name,
        );
        assert.equal(
          (await browserDownloads()).length,
          beforeDownloads,
          scenario.name,
        );
        results.push({ scenario: scenario.name, summary: run.summary });
        continue;
      }
      if (scenario.expectedFileRequests !== undefined)
        assert.equal(
          requests.filter(({ path }) =>
            path.startsWith("/api/file-storage/public/v2/file?"),
          ).length,
          scenario.expectedFileRequests,
          scenario.name,
        );
      if (scenario.readDuringFile) {
        assert.equal(run.summary.outcome, "success", scenario.name);
        assert.equal(run.results[0]?.status, "ALREADY_READ", scenario.name);
        assert.equal(run.summary.skippedAlreadyRead, 1, scenario.name);
        assert.equal(run.summary.readMarkedTotal, 0, scenario.name);
        assert.equal((await browserDownloads()).length, beforeDownloads);
        assert.equal(
          requests.some((request) => request.method !== "GET"),
          false,
        );
        results.push({ scenario: scenario.name, summary: run.summary });
        continue;
      }
      if (
        scenario.tableState === "hidden-first" ||
        scenario.tableState === "data-region" ||
        scenario.tableState === "hidden-region" ||
        scenario.tableState === "hidden-tbody" ||
        scenario.tableState === "data-thead" ||
        scenario.tableState === "data-tfoot"
      ) {
        assert.equal(
          requests.some(({ path }) => /other-task/.test(path)),
          false,
        );
        assert.deepEqual(
          await portal
            .locator("[data-avis-tasktype-badge]")
            .evaluateAll((badges) =>
              badges.map((badge) => (badge as HTMLElement).dataset.tasktype),
            ),
          ["ExamineDoc"],
        );
      }
      if (scenario.unrelatedRows) {
        assert.equal(
          requests.some(({ path }) => /outside-task|nested-task/.test(path)),
          false,
        );
        assert.deepEqual(
          await portal
            .locator("[data-avis-tasktype-badge]")
            .evaluateAll((badges) =>
              badges.map((badge) => (badge as HTMLElement).dataset.tasktype),
            ),
          ["ExamineDoc"],
        );
      }
      const newDownloads = (await browserDownloads()).slice(beforeDownloads);
      if (scenario.blocked) {
        assert.equal(run.summary.outcome, "error", scenario.name);
        assert.equal(run.summary.readMarkedTotal, 0, scenario.name);
        assert.equal(
          newDownloads.length,
          scenario.expectedDownloadsOnFailure ?? 0,
          scenario.name,
        );
        assert.equal(
          requests.filter((request) => request.method !== "GET").length,
          scenario.expectedMutationsOnFailure ?? 0,
          scenario.name,
        );
        if (scenario.mutationResponse) {
          assert.equal(run.results[0]?.readConfirmation, null, scenario.name);
          assert.equal(requests.at(-1)?.method, "POST", scenario.name);
        }
      } else {
        const task = run.results[0];
        const file = task?.files[0];
        assert(task);
        assert(file);
        assert.equal(run.summary.outcome, "success", scenario.name);
        assert.equal(
          task.taskId,
          scenario.expectedTask ?? "task-1",
          scenario.name,
        );
        assert.equal(
          task.title,
          tasks.find((item) => item.taskId === task.taskId)?.title,
        );
        assert.equal(run.summary.readMarkedTotal, 1, scenario.name);
        if (scenario.busyDuringConfirmation) {
          assert.equal(task.readConfirmation?.attempts, 2, scenario.name);
          assert.equal(
            requests.filter((request) => request.method === "POST").length,
            1,
            scenario.name,
          );
        }
        assert.equal(
          file.verification?.type,
          scenario.expectedType,
          scenario.name,
        );
        const saved = newDownloads.find((item) => item.id === file.downloadId);
        assert(saved, scenario.name);
        assert.equal(saved.state, "complete", scenario.name);
        assert.equal(saved.byExtensionId, extensionId, scenario.name);
        assert.deepEqual(
          readFileSync(saved.filename),
          Buffer.from(scenario.body),
          scenario.name,
        );
        if (scenario.expectedFileName) {
          assert.equal(file.fileName, scenario.expectedFileName, scenario.name);
          assert.equal(
            basename(saved.filename),
            scenario.expectedFileName,
            scenario.name,
          );
          assert(Buffer.byteLength(file.fileName) <= 240, scenario.name);
          assert.equal(file.originalFileName, scenario.fileName, scenario.name);
        }
        if (scenario.name === "valid-signed-long-name") {
          assert(file.fileName.endsWith(".bdoc"));
          assert(file.fileName.length <= 250);
          assert(basename(saved.filename).endsWith(".bdoc"));
        }
        if (scenario.name === "visible-row-limit")
          assert.equal(
            requests.some(
              (request) =>
                request.path.includes("task-1") ||
                request.path.includes("doc-1"),
            ),
            false,
          );
      }
      results.push({
        scenario: scenario.name,
        summary: run.summary,
        files: run.results.flatMap((task) => task.files),
        requests: [...requests],
      });
    }

    await reset({
      name: "navigation-during-launch",
      fileName: "notice.pdf",
      body: pdf,
      tasks: [first, second],
    });
    await instrument("navigation");
    const navigatingLaunch = start();
    await deadline(
      worker.evaluate(async () => {
        await (globalThis as AuditWorkerGlobal).__avisNativeAudit?.reached;
      }),
    );
    await portal.reload();
    await preparePortal();
    await reset({
      name: "replacement-document",
      fileName: "notice.pdf",
      body: pdf,
      tasks: [first, second],
    });
    await worker.evaluate(() => {
      (globalThis as AuditWorkerGlobal).__avisNativeAudit?.release();
    });
    const navigationReply = await deadline(navigatingLaunch);
    await worker.evaluate(() => {
      (globalThis as AuditWorkerGlobal).__avisNativeAudit?.restore();
    });
    assert.equal(navigationReply.ok, false);
    assert.equal(
      await portal.evaluate(() => window.__AVIS_EXTENSION_RUNNING__ === true),
      false,
    );
    assert.equal(requests.length, 0);
    results.push({
      scenario: "navigation-during-launch",
      launchRejected: true,
      replacementDocumentUntouched: true,
    });

    await reset({
      name: "parallel-starts",
      fileName: "notice.pdf",
      body: pdf,
      tasks: [first, second],
    });
    const otherSettings = { ...settings, maxTasks: 2, intervalSeconds: 0.2 };
    const starts = await control.evaluate(
      async ({ targetTabId, settings, otherSettings }) =>
        Promise.all([
          chrome.runtime.sendMessage({
            type: "portal/start",
            targetTabId,
            settings,
          }),
          chrome.runtime.sendMessage({
            type: "portal/start",
            targetTabId,
            settings: otherSettings,
          }),
        ]),
      { targetTabId, settings, otherSettings },
    );
    assert.equal(starts.filter((reply) => reply.ok).length, 1);
    const winner = starts[0].ok ? settings : otherSettings;
    assert.deepEqual(
      await portal.evaluate(() => window.__AVIS_EXTENSION_CONFIG__),
      {
        taskTypes: winner.taskTypes,
        maxTasks: winner.maxTasks,
        intervalMs: Math.round(winner.intervalSeconds * 1000),
      },
    );
    assert.deepEqual(
      await worker.evaluate(
        async () =>
          (await chrome.storage.local.get("avisSettings")).avisSettings,
      ),
      winner,
    );
    const concurrentRun = await completed();
    assert.equal(concurrentRun.summary.readMarkedTotal, winner.maxTasks);
    results.push({
      scenario: "parallel-starts",
      winner,
      summary: concurrentRun.summary,
    });

    for (const panel of ["dashboard", "reopened-popup"] as const) {
      await reset({ name: "spa-stop", fileName: "notice.pdf", body: pdf });
      holdStatus = true;
      statusGate = gate();
      statusReached = gate();
      assert.equal((await start()).ok, true);
      await deadline(statusReached.promise);
      await portal.evaluate(() => history.pushState({}, "", "/member/home"));
      const status: ExtensionReply<PortalStatus> = await control.evaluate(
        (targetTabId) =>
          chrome.runtime.sendMessage({ type: "portal/status", targetTabId }),
        targetTabId,
      );
      assert(status.ok);
      assert.equal(status.data.running, true);
      assert.equal(status.data.isTasksPage, false);
      if (panel === "dashboard") {
        await control.waitForFunction(
          () =>
            document
              .querySelector(".target-copy span")
              ?.textContent?.includes("/member/home") &&
            !(document.querySelector(".button-stop") as HTMLButtonElement)
              .disabled,
        );
        await control.locator(".button-stop").click();
      } else {
        const popup: Page = await context.newPage();
        await portal.bringToFront();
        await popup.goto(`chrome-extension://${extensionId}/popup.html`);
        await popup.waitForFunction(
          () =>
            !(document.querySelector("#stop") as HTMLButtonElement).disabled,
        );
        assert.equal(await popup.locator("#start").isDisabled(), true);
        await popup.locator("#stop").click();
        await stopped();
        await popup.close();
      }
      await stopped();
      statusGate.resolve();
      const run: EngineRun = await completed();
      assert.equal(run.summary.outcome, "stopped");
      assert.equal(run.summary.fileErrors, 0);
      assert.equal(
        requests.some((request) => request.method !== "GET"),
        false,
      );
      results.push({
        scenario: "spa-stop-" + panel,
        status: status.data,
        summary: run.summary,
      });
    }

    await reset({
      name: "slow-dashboard-status",
      fileName: "notice.pdf",
      body: pdf,
    });
    await instrument("slow-status");
    assert.equal((await start()).ok, true);
    await deadline(
      worker.evaluate(async () => {
        await (globalThis as AuditWorkerGlobal).__avisNativeAudit?.reached;
        const state = (globalThis as AuditWorkerGlobal).__avisNativeAudit!;
        state.completed = 0;
        state.peak = state.active;
      }),
    );
    // Measure one mounted panel. Reloading after instrumentation can count an
    // old page's pending request alongside the replacement page's first poll.
    const observed = await worker.evaluate(async () => {
      const state = (globalThis as AuditWorkerGlobal).__avisNativeAudit;
      if (!state) throw new Error("Status instrumentation is missing");
      for (let attempt = 0; attempt < 100 && state.completed < 2; attempt++)
        await new Promise((resolve) => setTimeout(resolve, 100));
      return { peak: state.peak, completed: state.completed };
    });
    assert(observed.completed >= 2, "Slow status polling must remain live");
    await control.locator(".button-stop:enabled").waitFor({ timeout: 7000 });
    assert.equal(observed.peak, 1);
    await control.locator(".button-stop").click();
    await stopped();
    await worker.evaluate(() => {
      (globalThis as AuditWorkerGlobal).__avisNativeAudit?.restore();
    });
    const slowRun = await completed();
    assert.equal(slowRun.summary.outcome, "stopped");
    results.push({
      scenario: "slow-dashboard-status",
      peakStatusRequests: observed.peak,
      completedStatusRequests: observed.completed,
      stopUsable: true,
      summary: slowRun.summary,
    });
    assert.deepEqual(errors, []);
    const report = {
      liveAvisAccountUsed: false,
      nativeBoundary:
        "Production bundle and real Chromium APIs; only the isolated test copy has an AVIS host grant.",
      scenarios: results,
      timings,
      timingScope:
        "Local fulfilled API fixtures and real native downloads; includes configured polling/retry waits, not production server latency or an SLO.",
      browserErrors: errors,
    };
    writeFileSync(
      resolve(evidenceRoot, "browser-audit-regressions.json"),
      JSON.stringify(report, null, 2) + "\n",
    );
    console.log(
      JSON.stringify(
        {
          auditRegressionScenarios: results.length,
          allPassed: true,
          browserErrors: errors,
        },
        null,
        2,
      ),
    );
  } finally {
    statusGate.resolve();
    await context?.close();
    assert(
      resolve(scratch).startsWith(scratchRoot + sep) &&
        basename(scratch).startsWith("fixed-audit-"),
    );
    rmSync(scratch, {
      recursive: true,
      force: true,
      maxRetries: 3,
      retryDelay: 100,
    });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.stack : String(error));
  process.exitCode = 1;
});
