# Architecture

## Source of truth

The baseline is `orkhust/avis` at commit
`007fc23e0ccd9bace41eac28702508fc90a41ac3`.
All 49 named engine functions remain in `src/entrypoints/console.ts`.
The portal, attachment, ZIP, XML, DER, signature and report contracts are
type-only declarations in `src/features/task-processing/engine-types.ts`.
This migration preserves executable syntax rather than refactoring business logic.
The popup's existing `taskTypes` and `maxTasks` now populate the engine's existing
filter and limit fields; upstream hard-coded those two fields to `null` and `0`.

All eight original files are retained in `tests/fixtures/upstream/`.
JavaScript fixtures use `.js.txt` and never enter the extension build.
`source.json` records the original commit, tree, file sizes, line counts,
SHA-256 hashes and Git blob IDs. Snapshots contain the exact Git object bytes,
without Windows line-ending conversion. Offline provenance tests reconstruct
the complete Git tree to verify that no original file is missing or changed.

`npm run audit:upstream -- <clone-directory>` additionally compares those
snapshots with the clone's actual Git objects, verifies its HEAD/tree and
records every named function's original and TypeScript line numbers in
`test-results/upstream-audit.json`. It reads committed objects so Windows
line-ending conversion cannot affect the comparison. The command does not
fetch or modify the clone and is separate from the offline verification suite.

## Original popup path

```text
Toolbar → original popup HTML/CSS + typed DOM script
           ├── chrome.storage.local: avisSettings
           └── chrome.scripting.executeScript, MAIN world
                ├── tasktype-badges.js ← typed unlisted entrypoint
                ├── window config / stop flags
                └── console.js ← complete typed V11 engine
```

WXT/Vite generates the manifest and executable assets. The original manifest
fields and permissions remain. The engine entrypoint returns the original
async expression's Promise so Chrome observes the same script completion.
Tests enforce executable AST parity apart from those two intentional config
values, and separately enforce the Promise return contract.

No new runtime validators, fallback endpoints, retries or cancellation mechanisms
have been added to the original scripts. The selected type filter is applied
before the maximum count, and tasks beyond that limit receive no preflight request.
The external-data types describe existing accesses without changing their checks.

## Preserved local dashboard

The existing React dashboard source files are byte-identical to the saved workspace.
Its service worker, Zod message boundary, settings repository and fixed target-tab
adapter remain. The adapter injects compiled `/console.js` rather than an unchecked
`public/avis-engine.js` copy.

The toolbar follows the upstream popup. Its existing `onClicked` handler is retained,
but Chrome does not emit that event while an action popup is configured.
The separate dashboard remains available at
`chrome-extension://<extension-id>/dashboard.html?targetTabId=<avis-tab-id>`.
Native dashboard messaging and settings persistence are browser-tested.

## Verification

`npm run verify` runs strict type checking, scoped Biome checks, 147 Vitest tests,
the production build and Chromium verification. Biome exceptions are limited to
rules that would rewrite upstream syntax, DOM text reads or original regexes.
The CSS/HTML snapshot formatting is preserved; all other checks remain active.

Behavior tests run original and typed scripts in isolated fixtures and compare
requests, downloads, delays, logs, reports and DOM results.
The browser test loads native MV3, compares original/built popup PNGs and runs
the bundled engine with browser fetches, crypto and downloads.

All AVIS routes are fulfilled in memory. The preview popup scripting boundary
is emulated, including Promise completion. Native extension loading, dashboard
messaging, storage and message rejection use actual Chrome extension APIs.
No live portal session is used.
