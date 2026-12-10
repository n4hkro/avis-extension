/** Portal contracts checked against the AVIS f2aada23 capture and frontend sources. */
export type ByteArray = Uint8Array<ArrayBuffer>;
export type PortalId = string | number;

export interface EngineLaunchOptions {
  taskTypes?: string[];
  maxTasks?: number;
  intervalMs?: number;
}

export type EngineLaunchResult =
  | { started: true }
  | { started: false; error: string };

export interface EngineRuntimeConfig {
  TASK_TYPE_FILTER: string | null;
  TASK_TYPE_FILTERS: string[] | null;
  MAX_TASKS: number;
  DOWNLOAD_ALL_ATTACHMENTS: boolean;
  SKIP_CONFIDENTIAL: boolean;
  VERIFY_FILES: boolean;
  VERIFY_BDOC_SIGNATURE: boolean;
  REQUIRE_BDOC_SIGNATURE_VERIFICATION: boolean;
  ALLOW_UNVERIFIED_BINARY_DOWNLOAD: boolean;
  MAX_FILE_SIZE_BYTES: number;
  MAX_VERIFY_SIZE_BYTES: number;
  VERIFY_SERVER_STATUS: boolean;
  MARK_ADMIN_DOC_REVIEW_AS_READ: boolean;
  MARK_EXAMINE_DOC_AS_READ: boolean;
  MARK_INT_DOC_EXAMINE_AS_READ: boolean;
  MARK_OUT_DOC_EXAMINE_AS_READ: boolean;
  REQUEST_RETRIES: number;
  SERVER_STATUS_POLL_ATTEMPTS: number;
  SERVER_STATUS_POLL_INTERVAL_MS: number;
  SERVER_READ_POLL_ATTEMPTS: number;
  SERVER_READ_TIMEOUT_MS: number;
  DOWNLOAD_DELAY_MS: number;
  TASK_DELAY_MS: number;
  URL_REVOKE_DELAY_MS: number;
  REQUEST_TIMEOUT_MS: number;
  BODY_TIMEOUT_MS: number;
  MAX_JSON_SIZE_BYTES: number;
  MAX_ZIP_ENTRIES: number;
  MAX_SIGNATURE_XML_BYTES: number;
  MAX_XML_ELEMENTS: number;
  MAX_XML_DEPTH: number;
}

export interface ReactRowProps {
  [name: string]: unknown;
  "data-row-key"?: unknown;
  rowKey?: unknown;
  recordKey?: unknown;
}

export interface ReactFiber {
  memoizedProps?: ReactRowProps | null;
  pendingProps?: ReactRowProps | null;
  return?: ReactFiber | null;
}

/** Optional identity fields must agree wherever the portal supplies them. */
export interface PortalResourceIdentity {
  taskNumber?: PortalId | null;
  task?: TaskMetadata | null;
  registerNumber?: PortalId | null;
  document?: {
    category?: string | null;
    documentNumber?: PortalId | null;
    registerNumber?: PortalId | null;
  } | null;
}

export interface ReviewActions extends PortalResourceIdentity {
  sendForReaders?: boolean | null;
  reviewComplete?: boolean | null;
}

export interface TaskMetadata {
  taskNumber?: PortalId | null;
  status?: string | null;
  type?: string | null;
  isNew?: boolean | null;
  isErroneous?: boolean | null;
  lastAction?: {
    code?: string | null;
    actionTs?: string | number | null;
  } | null;
}

export type TaskManagementResponse = PortalResourceIdentity;

export interface AdminDocReviewContext {
  taskNumber: string;
  taskIdMatchesTaskNumber: boolean;
  taskStatus: string | null;
  isNew: boolean | null;
  isErroneous: boolean | null;
  lastActionCode: string | null;
  lastActionTs: string | number | null;
  actions: ReviewActions;
}

export interface DiscoveredTask {
  taskType: string;
  documentId: string;
  taskId: string;
  taskStatus: string;
  title: string;
  source: string;
  rowElement: HTMLElement | null;
  taskNumber?: string;
  adminDocReviewContext?: AdminDocReviewContext;
}

export interface TaskInfo extends PortalResourceIdentity {
  downloaded?: boolean | null;
  isDownloaded?: boolean | null;
  isRead?: boolean | null;
  familiarized?: boolean | null;
  adminDocReviewContext?: AdminDocReviewContext | null;
}

export interface ApiCandidate<T> {
  data: T;
  path: string;
  status: number;
}

export interface OptionalTaskInfo {
  data: TaskInfo | null;
  path: string | null;
  status?: number;
  error?: string | null;
}

export interface ServerConfirmation extends OptionalTaskInfo {
  confirmed: boolean;
  attempts: number;
}

export interface HttpMutationResult {
  status: number;
  contentType: string;
  data: unknown;
}

export interface DownloadMutation {
  method: "PUT";
  path: string;
  httpStatus: number;
}

export interface ReadMutation {
  action: string;
  method: "PUT" | "POST";
  path: string;
  httpStatus: number;
  accepted: boolean;
}

export interface Attachment {
  fileId?: PortalId | null;
  id?: PortalId | null;
  name?: string | null;
  fileName?: string | null;
  contentType?: string | null;
  attachmentType?: string | null;
  confidential?: boolean | null;
  isConfidential?: boolean | null;
  main?: boolean | null;
  origin?: string | null;
  fileHash?: string | null;
  asanImzaSign?: boolean | null;
  pageCount?: number | null;
  pagesCount?: number | null;
}

export interface AttachmentResponse extends PortalResourceIdentity {
  attachmentFiles: Attachment[];
}

export interface NormalizedAttachment extends Attachment {
  name: string | null;
  confidential: boolean;
  main: boolean;
}

export interface DownloadableAttachment extends NormalizedAttachment {
  fileId: string;
  name: string;
}

export interface UnknownTaskGroup {
  taskType: string;
  count: number;
  examples: string[];
}

export interface DerElement {
  tag: number;
  start: number;
  end: number;
  next: number;
}

export interface CanonicalXmlAttribute {
  name: string;
  value: string;
  namespaceURI: string;
  localName: string;
}

export interface SignatureReference {
  uri: string;
  algorithm: string | null;
  status: string;
  expectedDigest: string;
  actualDigest: string | null;
  reason: string | null;
}

export interface BdocSignatureResult {
  verified: boolean;
  status: string;
  error?: string;
  signatureName?: string;
  canonicalizationMethod?: string;
  signatureMethod?: string;
  rsaSignatureVerified?: boolean;
  certificatePublicKeyMatchesRSAKeyValue?: boolean;
  certificateDigestStatus?: string;
  referenceResults?: SignatureReference[];
  signatureValueLength?: number;
  rsaModulusBits?: number;
  certificateTrustChainVerified?: boolean;
  revocationStatus?: string;
  limitation?: string;
}

export interface ZipEntry {
  name: string;
  rawName: ByteArray;
  unicodeName: string | null;
  flags: number;
  method: number;
  expectedCRC: number;
  compressedSize: number;
  uncompressedSize: number;
  localOffset: number;
}

export interface ZipIntegrity {
  name: string;
  size: number;
  crc32: string;
  status: string;
}

export interface FileVerification {
  valid: boolean | null;
  type: string;
  error?: string | null;
  note?: string;
  mimeType?: string | null;
  entries?: ZipIntegrity[];
  cryptoSignatureVerified?: boolean;
  signature?: BdocSignatureResult | null;
  certificateTrustChainVerified?: boolean;
}

export type FileStatus =
  | "MISSING_FILE_ID"
  | "DUPLICATE_ATTACHMENT_SKIPPED"
  | "CONFIDENTIAL_SKIPPED"
  | "FILE_ERROR"
  | "DOWNLOAD_COMPLETED"
  | "DOWNLOAD_TRIGGERED";

export interface FileResult {
  fileName: string;
  originalFileName?: string;
  fileId: string | null;
  status: FileStatus;
  error?: string;
  main?: boolean;
  attachmentType?: string | null;
  origin?: string | null;
  serverFileHash?: string | null;
  serverFileHashLength?: number | null;
  fileHashAlgorithmStatus?: string;
  isConfidential?: boolean | null;
  confidential?: boolean;
  asanImzaSign?: boolean | null;
  pageCount?: number | null;
  contentType?: string;
  size?: number;
  verification?: FileVerification;
  sha256?: string;
  downloadId?: number;
  actualFileName?: string;
  downloadConfirmed?: boolean;
}

export interface TaskCounts {
  attachmentsReturned: number;
  selectedAttachments: number;
  downloadTriggered: number;
  failed: number;
  confidentialSkipped: number;
  duplicateSkipped: number;
  missingFileId: number;
  unverified: number;
}

export type TaskStatus =
  | "UNSUPPORTED_TASK_TYPE_SKIPPED"
  | "PROCESSING"
  | "STOPPED_BY_USER"
  | "ALREADY_READ"
  | "DOWNLOAD_INCOMPLETE"
  | "ATTACHMENTS_CHANGED"
  | "NO_ATTACHMENTS"
  | "MAIN_ATTACHMENT_NOT_CONFIRMED"
  | "SERVER_DOWNLOAD_UNCONFIRMED"
  | "SERVER_READ_UNCONFIRMED"
  | "READ_MARKED"
  | "DOWNLOAD_COMPLETE"
  | "TASK_ERROR";

export interface DownloadConfirmation {
  statusEndpoint: string | null;
  confirmed: boolean;
  downloaded: boolean | null;
  attempts: number;
  error: string | null;
  mutationSent?: boolean;
  mutationEndpoint?: string | null;
  mutationHttpStatus?: number | null;
  alreadyDownloadedBeforeConfirmation?: boolean;
}

export interface ReadConfirmation extends ReadMutation {
  confirmed?: boolean;
  isRead?: boolean | null;
  attempts?: number;
  statusEndpoint?: string | null;
  error?: string | null;
}

export interface AfterState {
  downloaded?: boolean | null;
  isRead?: boolean | null;
  taskStatus?: string | null;
  taskType?: string | null;
  isNew?: boolean | null;
  lastActionCode?: string | null;
  lastActionTs?: string | number | null;
  reviewCompleteAvailable?: boolean | null;
  verification?: string;
  error?: string;
}

export interface TaskResult {
  title: string;
  taskType: string;
  documentId: string;
  taskId: string;
  taskNumber?: string | null;
  before?: TaskInfo | null;
  downloadConfirmation?: DownloadConfirmation | null;
  readConfirmation?: ReadConfirmation | null;
  after?: AfterState | null;
  files: FileResult[];
  counts: TaskCounts;
  status: TaskStatus;
  error: string | null;
  attachmentPath?: string;
}

export interface PreflightResult {
  task: DiscoveredTask;
  eligible: boolean;
  skipReason?: "ALREADY_READ" | "IN_PROGRESS";
  reason?: string;
  before: TaskInfo | null;
}

export interface HaltedTask {
  title: string;
  taskType: string;
  taskId: string;
  status: TaskStatus;
  error: string | null;
}

export interface PreflightReport {
  scanned: number;
  eligible: number;
  skipped: number;
  sequential: boolean;
  haltedOnTask: HaltedTask | null;
  results: {
    title: string;
    taskType: string;
    taskId: string;
    eligible: boolean;
    reason: string | null;
  }[];
}

export interface EngineSummary extends Record<string, unknown> {
  processedTasks: number;
  filesDownloadedTriggered: number;
  fileErrors: number;
  missingFileId: number;
  confidentialSkipped: number;
  duplicateSkipped: number;
  skippedAlreadyRead: number;
  skippedInProgress: number;
  skippedUnknownTaskCount: number;
  unknownTaskTypes: UnknownTaskGroup[];
  supportedTaskTypes: string[];
  downloadIncomplete: number;
  readMarkedTotal: number;
  adminDocReviewReadMarked: number;
  examineDocReadMarked: number;
  intDocExamineReadMarked: number;
  outDocExamineReadMarked: number;
  examineDocServerDownloadUnconfirmed: number;
  examineDocServerReadUnconfirmed: number;
  adminDocReviewServerDownloadConfirmed: number;
  adminDocReviewServerDownloadUnconfirmed: number;
  adminDocReviewMainAttachmentNotConfirmed: number;
  adminDocReviewReadActionUnavailable: number;
  serverDownloadedTrueBeforeRun: number;
  serverDownloadedFalseBeforeRun: number;
  serverDownloadedStatusUnknownBeforeRun: number;
  haltedOnTask: HaltedTask | null;
  sequentialProcessing: boolean;
  outcome: "success" | "error" | "stopped";
  completedWithErrors?: boolean;
  taskErrors: number;
  filesDownloadedCompleted: number;
}

export interface EngineRun {
  version: string;
  startedAt: string;
  completedAt: string;
  config: EngineRuntimeConfig;
  safety: Record<string, unknown>;
  summary: EngineSummary;
  unknownTaskTypesSkipped: UnknownTaskGroup[];
  results: TaskResult[];
}

export interface ExtensionState {
  running?: boolean;
  startedAt?: string;
  completedAt?: string;
  failedAt?: string;
  summary?: EngineSummary;
  error?: string;
}
