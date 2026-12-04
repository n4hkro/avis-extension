# Continuous deep audit — 4 December 2026

**Status: completed after interruption on 4 December 2026.** The third cycle's saved verification had passed before interruption; its report closure and the remaining archive-name/metadata review are now complete. Final validation: **308 tests / 15 files, Chrome MV3 and Firefox MV2 builds, native Chromium smoke and 28 audit scenarios passed; 0 known dependency vulnerabilities.**

Original audit deadline: **2026-12-04 07:50 Asia/Baku / 03:50 UTC**. Started **00:36:24 Asia/Baku**. Existing uncommitted changes and historical audit artifacts are the baseline and are preserved. No live AVIS account or real document is used.

## Cycle ledger

| Cycle | Start (Asia/Baku) | Review angle and coverage | Conservative allowance before starting | Result / duration |
| --- | --- | --- | --- | --- |
| 1 | 00:36:24 | Full source/config/test/script inventory; independent baseline; privacy, response validation, mutation prerequisites, launch/document lifecycle | Initial estimate: 60 min plus 10 min final checks/report; 7 h 13 min available | Completed 00:44:05; 7 min 41 s |
| 2 | 00:44:50 | Repeat full audit, emphasizing asynchronous panel liveness, document navigation during launch, download sender lifecycle and worker state | Cycle 1 measured 7 min 41 s; allow 30 min (over 3×) plus 10 min final reserve; over 7 h remain | Completed 00:53:03; 8 min 13 s |
| 3 | 00:53:30 | Repeat full audit with adversarial archive/XML/stream inputs, integrity semantics, parser bounds and format compatibility; recheck prior fixes and all gates | Cycles measured 7:41 and 8:13; allow 30 min plus 10 min final reserve; 6 h 56 min remain | Saved verify completed 00:56:27; 2 min 57 s. Report closure was interrupted. |
| Completion | 07:15:39 | Recovered saved logs, independently verified the interrupted state, completed Unicode-name and signature-metadata review, added regressions and finalized documentation | User requested completion of the interrupted audit | Final verify completed 07:23:11; Firefox build completed 07:24:11. |

Baseline: `npm run verify` passed (13 files / 263 tests, strict TypeScript, Biome, Chrome MV3 build, native Chromium smoke plus 15 audit scenarios; no browser errors). Vitest took 11.18 s; Chrome compilation took 1.327 s. Baseline entire verify observed complete within 85 s (conservative observation bound).

## Evidence and scope

The authoritative regression suite is `tests/` plus `src/shared/settings.test.ts`; browser flows run against the compiled extension with all portal requests mocked locally. Browser test copies receive a host permission to substitute for the toolbar gesture; production permissions are checked separately. Immutable upstream fixture provenance remains covered.

Findings, reproductions, fixes, command timings, coverage, final checks and remaining limitations are recorded below. Detailed command logs are kept under ignored `test-results/continuous-audit/`.

## Verified fixes from cycle 1

1. **P1 — Confidential duplicate bypass.** Main-first sorting and ID deduplication hid a confidential copy behind a public copy. Both metadata orders reproduced an actual download and subsequent read mutation. Confidentiality now propagates to every record sharing the storage file ID before selection/deduplication. Two unit cases and two native Chromium cases require zero file requests, zero downloads and zero mutations.
2. **P2 — Conflicting/malformed server status aliases.** A valid `downloaded` boolean allowed a conflicting or malformed `isDownloaded` through. Shared validation now requires all present status flags to be booleans and both download aliases to agree. Regression tests include accepted consistent aliases and a native rejection case.
3. **P1 — Revoked download prerequisite ignored.** ExamineDoc ignored `downloaded=false` in its final check; AdminDocReview had no final download-status check. Both flows now require a current positive download status before the read mutation. Tests prove no mutation and no next-task request; native Chromium also covers ExamineDoc revocation after a real completed download.
4. **P2 — Malformed attachment fields coerced into actionable metadata.** Arrays/objects used as IDs and non-string names/type fields were accepted through `String(...)`, allowing malformed records to download and mark read. IDs, names, attachment type and processing/privacy flags are now validated before any file request. Numeric zero IDs and independent attachment-record IDs remain supported.
5. **P1 — Refreshed Admin task identity could change.** A changed taskNumber redirected read completion to a different task after the original task's files downloaded. The taskNumber is now bound to the initial metadata and a later mismatch halts before querying or mutating the new identity.

Evidence: `cycle-1-reproduction.log` (5 failures), `cycle-1-validation-reproduction.log` (7 additional failures; conflicting unused attachment-ID hypothesis subsequently replaced with malformed fallback-ID coverage), and `cycle-1-verify.log`. Current suite: **277 tests / 14 files**, all passed. Full verify **74.322 s**, Firefox build command **3.259 s**, upstream audit **2.256 s**, dependency audit **2.794 s**. Native audit scenarios increased **15 → 19** with no browser errors. `git diff --check` passed; only existing line-ending notices were emitted.

## Review queue at the end of cycle 1 (subsequently resolved below)

- Navigation between separate tab-targeted injections may change which document receives a launch.
- Repeated dashboard polling may discard every response when the background takes longer than its poll interval.
- Download bridge sender validation currently depends on the tasks route, while an existing engine can survive SPA navigation.
- Archive filename/path ambiguity, excluded signature metadata, XML resource bounds, and service-worker lifetime need adversarial follow-up.

## Verified fixes and coverage from cycle 2

6. **P1 — Dashboard polling starvation.** With every status reply taking 1.8 s and polls starting every 1.2 s, all replies were discarded as stale and Stop stayed disabled throughout a running engine. Polls now allow one outstanding request; explicit action refreshes supersede it. Unit and native Chromium regressions require an enabled Stop and one active status request.
7. **P1 — Launch after full document navigation.** Separate config/file injections could launch a replacement AVIS document with absent config (unlimited engine defaults). Engine installation is now inert; launch checks the probed document key and supplies settings atomically. Platform `documentIds` are also used when provided. Native Chromium pauses installation, reloads the portal, then verifies rejection and zero API requests in the new document. The fallback key path is retained for older Firefox versions without platform IDs. The API rationale is supported by [Chrome scripting documentation](https://developer.chrome.com/docs/extensions/reference/api/scripting) and [Mozilla document ID documentation](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Work_with_documentId).
8. **P2 — Download observation ownership and cleanup.** A different document in the same tab could consume a previous document's ticket, and tab closure left watches pending until timeout. Watches now bind the sender document where supplied, reject mismatches and clear on tab removal. Unit tests cover replacement documents and tab cancellation; sender tests additionally reject subframes.

The speculative SPA-download failure did **not** reproduce in native Chromium: the sender URL remained compatible. A native successful SPA-download scenario was added; origin-based bridge authorization now explicitly supports the documented ongoing-run behavior and still checks extension sender, frame, document and Blob origin.

`cycle-2-reproduction.log`: 2 failing liveness/navigation regressions. `cycle-2-ticket-reproduction.log`: ownership regression plus missing lifecycle-cleanup coverage (the latter first failed on the absent method). `cycle-2-verify.log`: **281 tests / 14 files**, production Chrome build, smoke and **22 native audit scenarios**, all passed; **62.333 s** total. A final additional document-target regression passed afterward (`cycle-2-extra-unit.log`).

## Verified fixes and coverage from cycle 3

9. **P1 — Unsafe/ambiguous archive paths and payload-bearing directory entries.** Relative traversal, absolute paths, backslashes, control characters, empty path components and dot segments were accepted. An entry named as a directory could carry bytes while being excluded from signed-payload coverage. Archive paths now reject those forms and directory entries must have zero uncompressed size. Valid nested Unicode paths and empty directories remain supported.
10. **P2 — Ambiguous XML IDs and unbounded signature structure.** Fragment resolution chose the first duplicate ID; signature XML had no separate byte, depth or element bounds and DTD declarations reached DOMParser. Signature XML now requires valid UTF-8, at most 2 MiB, 20000 elements and 64 levels, and rejects DTD/entity declarations and duplicate Id/ID/id/xml:id values. Fragment lookup independently rejects duplicate targets. Oversized XML and DTD declarations are rejected before DOMParser is invoked.

`cycle-3-reproduction.log` contains **12 failing regressions** before these fixes. `cycle-3-fixed-unit.log` records **182 passing tests** across the focused four-file suite. `cycle-3-verify.log` and `.json` confirm the final saved check already succeeded before interruption: **301 tests / 15 files**, Chrome build, smoke and **26 native audit scenarios**, no browser errors; **68.127 s** total. The interruption left this report incomplete rather than leaving those tests failing.

## Completion after interruption

The saved state was checked before rerunning work. `completion-verify.log` independently confirmed the recovered baseline: **301 tests**, native smoke and **26 audit scenarios**, all passing in **92.245 s**. The remaining archive-name and excluded-metadata hypotheses then produced seven additional failures in `completion-path-reproduction.log`.

11. **P1 — Nested payloads incorrectly excluded as signature metadata.** The pattern `META-INF/signature.*.xml` also matched `META-INF/signature-uploads/unsigned.xml`. A valid BDOC containing this additional unsigned file was accepted and marked read. Signature selection and payload exclusion now match only direct children of META-INF; nested files must be covered by signed references. A permanent unit regression and native Chromium scenario require zero downloads and zero read mutations.

The path fix in item 9 was also completed for **both legacy and Unicode names**. A CRC-valid Unicode Path extra field could hide a raw `../outside.txt`, an absolute/backslash path, a file/directory mismatch, a duplicate legacy path or a change to reserved metadata identity. Both aliases are now validated and reserved against duplicates; metadata aliases must agree. Six unit regressions cover these cases, and native Chromium also rejects traversal hidden behind a safe Unicode name. Existing CP437, UTF-8, valid Unicode Path and signed-BDOC success tests still pass.

Changed during completion: `src/entrypoints/console.ts`, `tests/helpers/archive.ts`, `tests/integrity-adversarial.test.ts`, `scripts/browser-audit-regressions.ts` and the audit/user/architecture documents. The earlier uncommitted fixes remain present. Versions remain **2.1.1** in package and manifests.

## Final validation

| Check | Result | Saved evidence |
| --- | --- | --- |
| `npm run verify` | Passed in **75.851 s**: strict TypeScript, Biome, **308 tests / 15 files**, Chrome MV3 build, native smoke and **28 audit scenarios**; browserErrors is empty | `test-results/continuous-audit/completion-final-verify.log` and `.json` |
| `npm run build:firefox` | Passed in **3.275 s**, Firefox MV2 version **2.1.1** | `completion-firefox.log` and `.json` in the same directory |
| `npm run audit:upstream -- .migration/source-review` | Passed in **3.104 s**; all **8** immutable upstream files retain their commit/tree/blob provenance | `completion-upstream.log` and `.json`; `test-results/upstream-audit.json` |
| `npm audit --json` | Passed in **3.293 s**, **0** known vulnerabilities | `completion-dependencies.log` and `.json` |
| `git diff --check` | Passed; final whitespace and document-link checks recorded with the completion evidence | `completion-final-static.log` and `.json` |

The native reports are `test-results/browser-report.json` and `test-results/browser-audit-regressions.json`. Logs and browser reports are ignored local artifacts; the permanent test/script sources and this report are part of the working tree. README, extension README, architecture, migration and the previous fixes map link to this completion record. The final source and build fingerprint is saved in `test-results/continuous-audit/completion-final-state.json`.

At the user's subsequent request, ready-to-load Chrome MV3 and Firefox MV2 ZIP archives are included under [releases/](releases/README.md), with SHA-256 checksums. Every archived file matches the validated production build; manifests remain version 2.1.1 with the same four permissions and no host grants. Packaging does not include the browser test copies.

## Queue closure and remaining limits

- Navigation between launch injections and slow dashboard status replies are covered by the cycle 2 document-identity and sequential-poll fixes and their native regressions.
- Same-document SPA download authorization is covered by the successful native scenario as well as sender, frame, origin and document checks.
- Archive paths, alternate filename encodings, directory payloads, nested signature metadata, XML identities and parser bounds are covered by cycle 3 and the completion regressions above.
- Download watches remain in memory. Worker loss or a missing/expired ticket cannot produce positive download confirmation; the bridge/engine error path stops before read mutations. Resumption after worker restart is not implemented. A forced native service-worker suspension was not tested.
- Only the first matching signature XML directly inside META-INF is verified. Additional signature XML files, `mimetype` and `META-INF/manifest.xml` are excluded from payload coverage; the result does not verify every embedded signature or all metadata. Nested signature-prefixed directories receive no such exemption.
- Certificate trust chain, certificate validity/revocation, unsupported BDOC transforms/algorithms, complete PDF parsing, server fileHash comparison and server inbox pagination retain the documented scope limits. Already-read rows still consume the selected visible-row limit.
- No live AVIS account or real document was used. Native Chromium uses mocked portal responses and a test-copy host grant to substitute for the toolbar gesture; production builds retain their four permissions and no host grant. Firefox compatibility was checked with its build and API models, without a native Firefox browser run. Backend contracts and real certificate trust remain outside these tests.
