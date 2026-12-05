# Architecture

Version 2.2.6 checks optional portal task/document identities on attachment envelopes, action permissions and nonempty mutation acknowledgements as well as status DTOs. Every attachment refresh follows the same rule, so a matching file list cannot hide a changed envelope identity. ORDER checks its resolved taskNumber. Empty successful mutation replies remain supported; nonempty replies must be JSON objects without business errors. An invalid acknowledgement stops the queue without retry or follow-up confirmation. `AVIS-CAPTURE-RESPONSE-REVIEW.md` maps capture evidence and modeled failure cases.

Version 2.2.5 gives the nearest task row's DOM/React identity ownership over keyed descendants, rejects duplicate object keys across portal JSON responses, and detects HTML and bounded JSON business errors returned with generic binary MIME. The JSON key scanner is iterative to preserve the 32 MiB response budget without regex stack overflow. Download names avoid Windows device basenames and fit a 240-byte UTF-8 budget without splitting Unicode code points; original names remain in reports. `AVIS-CAPTURE-COMPLETION.md` records the source and validation map.

Version 2.1 addresses the initial 29 findings in `REPO-AUDIT.md`; version 2.1.1 addresses the subsequent 25 in `REPO-AUDIT-CURRENT.md`. `AUDIT-FIXES.md` and `AUDIT-FIXES-CURRENT.md` map each round to implementation and validation. Upstream snapshots remain immutable references; current executable syntax intentionally differs.

`DEEP-AUDIT-2026-12-04.md` records the subsequent three audit cycles and their completion after interruption, including privacy propagation, current mutation prerequisites, document-bound launches, polling liveness and archive/XML hardening.

Version 2.1.2 raises the bounded portal JSON budget to 32 MiB, starts Blob saves through the native downloads API, polls download state to recover missed events and keep the MV3 worker active, and carries individual file failures into the panel's run error.

Version 2.2.0 applies the AVIS f2aada23 capture contracts: separate internal/outgoing read mutations, fresh per-module action checks, order review familiarized confirmation, response identity checks, storage fileId semantics and verified BDOC containers carrying PDF names. `AVIS-CAPTURE-ANALYSIS.md` maps each change to captured exchange IDs and source files. Request IDs use a local numeric BigInt counter following the captured portal format; the engine no longer executes or depends on Webpack module 90205.

Version 2.2.1 fetches with no-store and redirect rejection, binds a run to the initial JWT issuer/subject/employee/login session, and rechecks the complete attachment manifest immediately before each read mutation and ORDER downloaded PUT. Renewal of the same session is allowed; logout or a different login stops requests and prevents saving an in-flight file. Claims provide a continuity check, not JWT authentication; authorization remains the server's responsibility. Unrecognized JWT payloads must retain identical token bytes.

Version 2.2.2 rechecks the attachment manifest after file verification and before saving, and again before requesting each subsequent file. A failed check stops the queue as well as a changed manifest. Safe stop prevents a new native download from starting after a pending manifest response. Format verification considers all names for the same storage ID, both name/fileName fields, Content-Disposition and MIME. It enforces the declared PDF/ZIP/BDOC requirements together, while retaining the captured verified-BDOC-with-PDF-name exception. Unencoded File Storage bodies must match a supplied Content-Length; encoded responses use the decoded byte budget without comparing it to the compressed length. Portal JSON resources require complete HTTP 200 replies without Content-Range. Contradictory ORDER familiarized/isRead booleans fail before being used as read confirmation.

Version 2.2.3 resolves one identity per table row: committed DOM keys take precedence over React metadata, host props precede fiber fallback, and fiber traversal stops at the nearest key. A row's host props own its descendant candidates. Ambiguous React identities or conflicting documents for one module/task reject launch before portal requests. Queue deduplication includes the task type. The HTTP body reader checks supplied Content-Length for every unencoded response, enforces budgets on decoded bytes, and rechecks login continuity after reading. Mutations reject HTTP 206 and Content-Range. JSON media types are matched exactly and case-insensitively; source-defined applicationErrorCode and validationExceptions fields are included in error detection. Evidence is mapped in AVIS-CAPTURE-REVALIDATION.md.

Version 2.2.4 decodes all JSON bodies with fatal UTF-8 validation and checks both Content-Disposition filename forms, preserving quoted delimiters, escapes, language tags and UTF-8/ISO-8859-1 bytes. Duplicate/undecodable filename parameters fail before saving. Runs bind an existing session-id storage value in addition to JWT continuity; a localStorage listener latches foreign login/logout/clear events even if another tab restores the token. The listener is removed in the completion promise's finally path, and session failures bypass GET retries. Dot-segment and control-character IDs are rejected before path construction; task badges apply the same row-key rules. AVIS-CAPTURE-DEEP-REVIEW.md maps evidence, regressions and limitations.

Attachment comparisons ignore list order and identical duplicate rows, while retaining file ID, both name fields, main/signature type, confidentiality, opaque server hash, origin and signature metadata. Conflicting hashes for one file ID are rejected. A changed list produces ATTACHMENTS_CHANGED without continuing the queue. This recheck narrows concurrent-edit races; it cannot provide a server-side atomic transaction or prove content immutability when the server supplies no usable version identifier.

Mutation responses may be empty, as in the captured successful exchanges, or valid JSON without an error envelope. Nonempty HTML, malformed JSON and error/errors/validationException responses fail without retrying the mutation. If a read mutation was accepted but a subsequent confirmation request fails, its accepted state remains in readConfirmation and the task is SERVER_READ_UNCONFIRMED.

## Control flow

```text
Toolbar popup / React dashboard
  → validated extension messages → background service worker / MV2 page
      → fixed AVIS target tab, exact origin and tasks route
      → isolated download bridge
      → document-bound inert console.js installation
      → MAIN identity check + selected config + launch
          → launch acknowledgement after setup
          → sequential queue continues independently
          → required status → attachments → verification
          → native browser download completion
          → server download/read confirmation
          → run state and summary
```

Both panels use the same settings repository, message schema, portal controller and outcome presentation. The popup captures the target tab once. Polling updates running/stopRequested/summary/runError; no start Promise blocks stop. The dashboard is reachable from the popup. Startup rejection is returned explicitly; later task and fatal errors remain in page state.

Settings must load successfully before either panel can start work. React handlers snapshot event values before state updaters execute. Status request generations prevent stale replies from replacing newer state, and popup-local errors remain until a field changes or a new action begins. The controller serializes same-tab launches before saving or injecting settings. Existing runs are probed on every AVIS route so SPA navigation preserves stop control; new starts still require the tasks route. All asynchronous extension APIs use the Promise-capable `wxt/browser` namespace, including Firefox MV2.

`console.js` installs `window.__AVIS_EXTENSION_LAUNCH__` without starting work. The controller invokes it with selected settings only after checking the probed document key, using the platform document target when available. The launch function returns `EngineLaunchResult`; `window.__AVIS_EXTENSION_COMPLETION__` tracks the independent queue. A page running guard rejects duplicate engines. A safe stop is checked before every new HTTP request, retry and mutation, and between files/tasks. The current operation has a bounded wait. Dashboard polls remain sequential even when each reply takes longer than the poll interval; action-triggered refreshes invalidate earlier replies.

## Download confirmation

The engine creates an AVIS Blob URL and asks the isolated bridge to start a native download. The background validates the extension sender, main frame, AVIS origin, request shape, basename and Blob origin, registers an observation before calling `downloads.download`, then returns a ticket bound to the tab and sender document when the browser supplies its ID. Existing bridges remain usable after same-document navigation. The engine waits for the ticket without clicking a page link. The background handles `downloads.onCreated` races and also binds the ID returned by the native API; `onChanged` and bounded periodic `search` confirm completion. Polling recovers missed events and keeps the MV3 worker active during the wait. Interruption, missing download, expired ticket and unavailable worker fail closed. Tracking is bounded, stale tickets expire, and closing a tab clears its watches. A failed download does not reach read mutations. Blob URLs are revoked after completion/failure.

The four production permissions are activeTab, scripting, storage and downloads; no host grant is added. MAIN-world code shares the portal's JavaScript environment. The bridge is an integration boundary for the trusted portal, not protection against a compromised same-origin page. Tokens stay in the portal and are read fresh for each request; the extension does not persist them.

## Processing and integrity

Task filters precede the visible-row limit. Already-read rows consume that limit. Unknown task types have no endpoints. Required status failures and empty attachment lists stop the queue. AdminDocReview requires MAIN_SIGN, completed browser downloads, downloaded=true, fresh reviewComplete and positive read metadata or a familiarized review DTO after complete. Incoming/internal/outgoing documents retain separate status, action and markAsRead paths. Each requires all browser downloads, server downloaded=true, a fresh boolean read/examine permission, a final status check and post-mutation isRead=true. Mutations are single-shot. Supplied task/document identities must match the selected row, including every poll. Attachment record id is never substituted for the storage fileId.

Discovery uses one document-ordered selector, rejects hidden/inert/aria-hidden ancestors, and excludes its own badge text from titles. Empty filtered selections are successful no-ops. AdminDocReview rechecks read metadata and skips already-read tasks without repeating complete; actions are queried only immediately before complete. Confirmation polls metadata and, when needed, the dedicated review DTO without depending on action eligibility. Confidential aliases are combined conservatively, and malformed flags are rejected.

Fetch headers have a 15-second timeout. Body/JSON/decompression reads check a 60-second total deadline before and after reads, including immediately ready streams. GET may retry once; PUT/POST never retry. File responses must be complete HTTP 200 responses without Content-Range. Stream limits are 250 MiB per downloaded file, 32 MiB for JSON, 100 MiB compressed/decompressed ZIP total, and 10000 archive entries. Oversized JSON errors include the endpoint and budget; incomplete-download errors include up to three file names and their causes. Oversized ZIPs are rejected. Local CRC/size fields, mandatory data descriptors, per-entry disk fields and overlapping records are validated. ZIP filenames honor UTF-8, CP437 and matching Unicode Path hints. Decompression is bounded even if the declared size lies.

Archive paths reject traversal, absolute paths, empty components, backslashes and control characters. Both encoded and Unicode names are checked and reserved against duplicates; aliases cannot change file/directory identity or reserved metadata names. Directory entries must be empty. Only signature XML files directly inside META-INF are excluded as signature metadata; nested payloads still require signed references. Signature XML is bounded to 2 MiB, 20000 elements and 64 levels; DTD/entity declarations and duplicate IDs are rejected.

ADOC/BDOC filenames cannot fall back to generic ZIP verification. All payload entries must be covered by the checked signature. Signature algorithm and certificate trust limitations are documented in README.md and reported explicitly. Success, stopped and error outcomes are distinct; task errors are separate from file errors. Legacy report aliases remain available.

The first matching direct signature XML is verified. Additional signature files, the manifest and mimetype are outside payload coverage; the result does not verify every embedded signature. Download watches are held in memory: a worker restart loses confirmation state and the engine fails without a read mutation instead of resuming an unconfirmed download.

Format checks use the complete source name before sanitizing or shortening download names. An expected PDF must have a PDF header or be a fully verified BDOC: ordinary ZIPs remain rejected, and verified BDOCs are saved with .adoc while originalFileName retains the source name. XML SignedInfo, SignatureValue and KeyInfo are structurally scoped to the selected Signature. Badge observers include character-data changes and a bounded periodic rescan for React-only props changes; disconnect clears both mechanisms.

## Verification

Unit tests validate independent expected outcomes for engine, panel, download tracker and Firefox MV2 API initialization. Legacy comparisons remain only where appropriate for unchanged badge behavior; provenance tests still reconstruct the pinned Git tree. `audit:upstream` records original/current hashes and function inventories without asserting runtime parity.

Local capture replay covers all 20 status snapshots separately. Nineteen have matching document attachment lists and complete captured file bodies, including their HTTP headers. INTERNAL H00291 has no matching document manifest; its status is validated without borrowing another document's files. Later server transitions remain modeled. Capture data and tokens are not packaged with the extension.

The Chromium smoke and audit regression scripts load a real extension, exercise native scripting/messaging/storage/downloads, edit production React controls, verify rejected file scenarios, test simultaneous starts, and stop running queues after SPA navigation from both panels. They use a copy with AVIS host access solely to substitute for a toolbar activeTab gesture. All AVIS routes are mocked; production output has no host permission. Firefox builds and callback-versus-Promise API-model tests run locally; a native Firefox browser is not part of the test harness.
