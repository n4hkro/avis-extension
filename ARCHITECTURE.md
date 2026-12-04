# Architecture

Version 2.1 addresses the initial 29 findings in `REPO-AUDIT.md`; version 2.1.1 addresses the subsequent 25 in `REPO-AUDIT-CURRENT.md`. `AUDIT-FIXES.md` and `AUDIT-FIXES-CURRENT.md` map each round to implementation and validation. Upstream snapshots remain immutable references; current executable syntax intentionally differs.

`DEEP-AUDIT-2026-12-04.md` records the subsequent three audit cycles and their completion after interruption, including privacy propagation, current mutation prerequisites, document-bound launches, polling liveness and archive/XML hardening.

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

The engine creates an AVIS Blob URL and asks the isolated bridge to register a download observation. The background validates the extension sender, main frame, AVIS origin, request shape and Blob origin, then returns a ticket bound to the tab and sender document when the browser supplies its ID. Existing bridges remain usable after same-document navigation. The engine clicks the download link and waits for the ticket. The background matches the exact Blob URL via `downloads.onCreated` and waits for `complete` via `onChanged`/`search`. Interruption, missing download, expired ticket and unavailable worker fail closed. Tracking is bounded, stale tickets expire, and closing a tab clears its watches. A failed download does not reach read mutations. Blob URLs are revoked after completion/failure.

The four production permissions are activeTab, scripting, storage and downloads; no host grant is added. MAIN-world code shares the portal's JavaScript environment. The bridge is an integration boundary for the trusted portal, not protection against a compromised same-origin page. Tokens stay in the portal and are read fresh for each request; the extension does not persist them.

## Processing and integrity

Task filters precede the visible-row limit. Already-read rows consume that limit. Unknown task types have no endpoints. Required status failures and empty attachment lists stop the queue. AdminDocReview requires MAIN_SIGN, completed browser downloads, downloaded=true, fresh actions and positive read metadata after complete. ExamineDoc requires downloaded and post-mutation isRead confirmation. Int/Out retain distinct paths and require server download confirmation without an inferred read mutation.

Discovery uses one document-ordered selector, rejects hidden/inert/aria-hidden ancestors, and excludes its own badge text from titles. Empty filtered selections are successful no-ops. AdminDocReview rechecks read metadata and skips already-read tasks without repeating complete; confirmation polls metadata without depending on action eligibility. Confidential aliases are combined conservatively, and malformed flags are rejected.

Fetch headers have a 15-second timeout. Body/JSON/decompression reads check a 60-second total deadline before and after reads, including immediately ready streams. GET may retry once; PUT/POST never retry. File responses must be complete HTTP 200 responses without Content-Range. Stream limits are 250 MiB per downloaded file, 2 MiB for JSON, 100 MiB compressed/decompressed ZIP total, and 10000 archive entries. Oversized ZIPs are rejected. Local CRC/size fields, mandatory data descriptors, per-entry disk fields and overlapping records are validated. ZIP filenames honor UTF-8, CP437 and matching Unicode Path hints. Decompression is bounded even if the declared size lies.

Archive paths reject traversal, absolute paths, empty components, backslashes and control characters. Both encoded and Unicode names are checked and reserved against duplicates; aliases cannot change file/directory identity or reserved metadata names. Directory entries must be empty. Only signature XML files directly inside META-INF are excluded as signature metadata; nested payloads still require signed references. Signature XML is bounded to 2 MiB, 20000 elements and 64 levels; DTD/entity declarations and duplicate IDs are rejected.

ADOC/BDOC filenames cannot fall back to generic ZIP verification. All payload entries must be covered by the checked signature. Signature algorithm and certificate trust limitations are documented in README.md and reported explicitly. Success, stopped and error outcomes are distinct; task errors are separate from file errors. Legacy report aliases remain available.

The first matching direct signature XML is verified. Additional signature files, the manifest and mimetype are outside payload coverage; the result does not verify every embedded signature. Download watches are held in memory: a worker restart loses confirmation state and the engine fails without a read mutation instead of resuming an unconfirmed download.

Format checks use the complete source name before sanitizing or shortening download names; expected PDF validation precedes generic ZIP sniffing. XML SignedInfo, SignatureValue and KeyInfo are structurally scoped to the selected Signature. Badge observers include character-data changes and a bounded periodic rescan for React-only props changes; disconnect clears both mechanisms.

## Verification

Unit tests validate independent expected outcomes for engine, panel, download tracker and Firefox MV2 API initialization. Legacy comparisons remain only where appropriate for unchanged badge behavior; provenance tests still reconstruct the pinned Git tree. `audit:upstream` records original/current hashes and function inventories without asserting runtime parity.

The Chromium smoke and audit regression scripts load a real extension, exercise native scripting/messaging/storage/downloads, edit production React controls, verify rejected file scenarios, test simultaneous starts, and stop running queues after SPA navigation from both panels. They use a copy with AVIS host access solely to substitute for a toolbar activeTab gesture. All AVIS routes are mocked; production output has no host permission. Firefox builds and callback-versus-Promise API-model tests run locally; a native Firefox browser is not part of the test harness.
