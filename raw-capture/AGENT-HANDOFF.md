# AVIS Raw Capture — Agent Handoff & Inventory Specification

**Status:** static code review of `fix/raw-capture-hardening-2026-12-01` / Raw Capture 1.3.0, 2026-12-01  
**Purpose:** define how a downstream coding agent should turn capture exports into a reliable AVIS/KARG extension specification.  
**Runtime status:** no live AVIS/KARG browser session was available during this review. Do not treat this document as proof that a route, selector, or endpoint was exercised in production.

## 1. What the export is — and is not

Raw Capture is a browser-observation tool. It records what the permitted Chrome session actually loads and what the operator actually opens or interacts with. It does not enumerate the entire backend, discover every permission-gated page, or prove that an unobserved endpoint exists.

The downstream agent must preserve three evidence classes:

- **observed** — directly present in a capture record or a downloaded client asset.
- **inferred** — deduced from a bundle, route definition, call-site, naming convention, or correlated event; include the evidence and confidence.
- **unknown** — not seen or not proven. Never fill this gap with a guessed endpoint, selector, enum, or request body.

A fourth useful state is **runtime-confirmed**: an observed item reproduced in a second safe session or explicitly verified in the portal UI. Keep that separate from a single observation.

## 2. Export structure

The popup exports:

- `avis_raw_inventory.json`: session metadata, ordered records and asset metadata. It does **not** embed the binary contents of assets.
- `avis_raw_capture.zip`: the JSON inventory plus raw downloaded files under `assets/`.

The JSON top-level shape is:

| Property | Meaning |
|---|---|
| `format` | `AVIS_RAW_CAPTURE_V1` |
| `exportedAt` | Export timestamp |
| `session` | Session id, portal origin, original tab id, explicitly approved extra origins, start/stop times and counters |
| `records[]` | One stored observation per record |
| `assets[]` | Metadata for raw client files in the ZIP |
| `policy` | Notes about intentionally omitted payload values |

A record wrapper contains an IndexedDB-generated `id`, `sessionId`, storage `time`, `frameId`, `tabId`, a redacted `page` path, optional `ingestSource` provenance metadata and the observation in `data`. `ingestSource: "main-world-bridge"` identifies page-world observations; it is not a cryptographic authenticity proof.

### Record kinds

| `data.kind` | Important fields | Interpretation |
|---|---|---|
| `dom-snapshot` | `reason`, `page`, `dom.nodes[]`, `frames[]`, `scripts[]`, `stylesheets[]`, `resources[]`, `runtime` | DOM/control inventory at one point in time |
| `user-interaction` | `event`, `time`, `target`, optional `form`, `control`, `key` | User action metadata; no typed field value |
| `route-change` | `via`, `path`, `time` | SPA history/hash transition |
| `network` | `transport`, `request`, `response`, `startedAt`, `durationMs` | Page-world Fetch/XHR, `sendBeacon`, or WebSocket/EventSource metadata |
| `browser-network-event` | `source`, `phase`, `requestId`, `method`, `resourceType`, `url`, `documentUrl`, frame/tab ids, headers, status/error | Chrome `webRequest` lifecycle metadata |

Unknown `kind` values must be preserved rather than discarded; a future capture version may add new record types.

### DOM nodes

A node may contain:

- `index`, `parentIndex`, `tag`;
- `attributes` (filtered and partly redacted);
- `visible`;
- optional `label`;
- optional `formControl`.

The snapshot is not a full HTML serialization. It does not contain arbitrary text nodes, computed layout, pixel coordinates, full CSS cascade, or a complete accessibility tree. Build control identity from several signals: `tag`, `role`, `data-testid`, `id`, `name`, safe `aria-*` attributes, label, parent chain, route and frame. Do not bind an automation to visible text alone.

### Network schemas

Fetch/XHR records contain endpoint metadata (origin, redacted pathname, query key names and inferred query value types), method, request-header names, an optional request-body descriptor, response status/MIME/header names and, for eligible JSON responses, a key/type schema.

The schema collector is intentionally lossy:

- maximum depth: 8 levels;
- maximum object keys: 200;
- array samples: first 4 elements, with duplicate schemas removed;
- JSON request/response inspection is stream-capped at 2 MB; response parsing is skipped when that cap is exceeded; XHR schema traversal has a node budget;
- payload values are not stored.

For JSON string bodies, the collector derives a schema. FormData/URLSearchParams retain field names only. Text bodies retain only encoding/length. Blob/ArrayBuffer retain type/size. The 1.3.0 Fetch hook also clones a `Request` object and derives a value-free schema for JSON and URL-encoded body content types, with a hard 2 MB stream-read cap. Multipart and binary Request bodies remain descriptor-only.

Browser-level request body records retain form field names and raw-part counts/byte lengths, not the raw values. They do not provide an API response-body schema. The bridge caps records at 2 MB, records at 3,000/minute, asset URLs at 300/minute, and its startup queue at 50 messages.

### Asset metadata

The ZIP's asset entries are indexed by URL, relative file path, MIME, byte count and capture time. Use the asset URL to map each file back to its originating script/style/resource. Do not assume every downloaded file is an application bundle: JSON, SVG, source maps and fonts may also be present.

## 3. Correlating API traffic correctly

1. Group `browser-network-event` records by `requestId` and retain each lifecycle `phase`. Expected phases include `before-request`, `before-send-headers`, `headers-received`, `completed` and `error`.
2. Do **not** assume page-world Fetch/XHR records share the browser `requestId`. There is no explicit shared identifier in the current implementation.
3. Correlate Fetch/XHR and browser events only as a best-effort join using method, origin, redacted path, timestamp, tab and frame. Mark such joins as inferred.
4. Deduplicate endpoint definitions by normalized `origin + method + path template`, but keep each observed call as a separate example.
5. Preserve query key names and type sets. Values are deliberately omitted.
6. Keep observed response statuses and schema variants separate; the same endpoint may return different shapes for empty, paginated, error or permission-dependent states.

For every API entry, record:

- normalized endpoint and exact observed method;
- transport(s) and evidence record ids;
- query keys and inferred types;
- request schema and known omissions;
- response status variants, MIME and response schema;
- triggering page/route, control/action and task type if observed;
- whether the call appears read-only or state-changing;
- confidence, first/last observation and caveats.

Never infer a mutation method or request body solely from a route name.

## 4. Recommended normalized output for the future agent

Keep the raw export immutable. Generate derived files separately:

| Derived file | Content |
|---|---|
| `site-map.json` | Route hierarchy, labels, route parameters, parent/child navigation and evidence |
| `pages.json` | Page states keyed by origin, normalized path, query-key set and role/session |
| `controls.json` | Buttons, links, tabs, menu items, filters, fields, table controls and stable selector candidates |
| `interactions.json` | Chronological action → resulting snapshot/route/network observations |
| `api-endpoints.json` | Deduplicated endpoint/method inventory |
| `api-contracts.json` | Request/response schemas and observed variants |
| `assets-index.json` | URL-to-file mapping, MIME, size and bundle/source-map relations |
| `coverage.json` | Which routes, task types, statuses, menus, table states and roles were actually visited |
| `unknowns.md` | Missing evidence, unobserved branches and questions for the next work-device session |

Stable selector priority should be:

1. unique `data-testid` / stable application test attribute;
2. stable `id` or accessible role/name combination;
3. stable `name` plus control type;
4. a short, verified parent/child selector chain;
5. visible text only as a final fallback.

Every proposed selector must be checked for uniqueness in its captured DOM state. Record alternatives and the state in which the selector was seen.

## 5. Work-device capture playbook

Capture is manual exploration, not a crawler. Use an authorized account and only actions permitted by the organization. Prefer a test environment or safe read-only navigation. Do not submit, sign, approve, register, dispatch, delete, forward, or otherwise change business state merely to discover a button.

### Session A — application shell

1. Open the AVIS/KARG portal and note the exact HTTPS origin.
2. Start a Raw Capture session and confirm the initial `dom-snapshot` appears.
3. Capture the initial landing page, header, sidebar, breadcrumbs, status counters and visible tabs.
4. Open every top-level navigation item; record the resulting route and snapshot.
5. Open each submenu, accordion, dropdown, context menu and modal separately. Capture the open state, then close it and capture the return state.
6. Record hover and keyboard navigation where safe (Tab, Enter, Escape and arrow keys).
7. Scroll long pages to top, middle and bottom; wait for lazy-loaded sections and take snapshots.

### Session B — page and table states

For each route actually available to the account:

- capture default, empty and populated states where available;
- test search fields, safe filters, sort controls, page-size controls and pagination;
- record table column headings and whether the table is virtualized;
- open a row/detail view without committing a workflow action;
- capture validation messages only with non-sensitive test inputs and without submitting a live mutation;
- record loading, empty, error and success states if naturally encountered.

### Session C — task and document coverage

For every task type and status visible to the account:

- capture at least one representative list state and detail state;
- record the displayed task type/status labels and the corresponding route;
- observe attachment list metadata and ordinary read-only preview behavior only when allowed;
- distinguish "downloaded", "read", "in progress", "completed" and other server flags; do not assume they are equivalent;
- record each action's visible availability without activating an irreversible action.

A task type that does not appear in the current account is **unknown**, not unsupported.

### Session D — roles and permissions

If the organization authorizes multiple roles, capture each role in a separate session/export. Do not compare accounts by copying credentials or changing account state. Mark permission-dependent UI as role-scoped.

### Export and verification

1. Stop capture after completing one planned pass.
2. Export both JSON and ZIP before clearing the session.
3. Parse the JSON and verify the top-level format, session id, record count and presence of expected record kinds.
4. Check that browser request lifecycle events have coherent `requestId`/phase groups.
5. Check the ZIP for JS/CSS/map files and compare asset metadata with the actual entries.
6. Search the export for accidental names, tax identifiers, tokens or other confidential values before sharing it.
7. Only after successful verification, clear the session and begin the next origin/role pass.
8. Maintain a capture log: operator role, origin, route list visited, task types seen, start/end time, skipped actions and known gaps.

Do not delete a session before both exports are verified. The popup currently permits only one session at a time; export and clear it before starting a separate session.

## 6. Current implementation gaps to account for

These are code-review findings, not runtime test results. Their practical impact is described so the next implementation can prioritize them.

### P1 — cross-origin browser network visibility

The manifest declares `webRequest` and allows optional HTTPS hosts, but the popup requests permission only for the active portal origin. Chrome requires host access to both the requested URL and the request initiator for sub-resource `webRequest` events. Consequently, browser-level lifecycle records for a separate API/CDN origin may be absent. Page-world Fetch/XHR hooks can still observe calls made through those APIs, but that does not make the browser-level stream complete.

**Follow-up:** after discovering a real external origin, offer a clearly labeled, user-initiated permission request for that exact origin. Do not request all HTTPS hosts by default. Record granted origins in the session metadata.

### P1 — Stop/resume and frame targeting

The scripts are registered/injected with `allFrames: true`, but popup `tabs.sendMessage` calls target the default frame (the main frame) unless a frame id is supplied. The worker's inactive session state prevents further records from being stored after Stop, but child-frame page hooks may continue running. The popup also disables Start whenever a session id exists, so the MAIN-world `START` command is not exposed as a usable resume operation.

The session state does not store the originating tab id. Stop and manual snapshot use whichever tab is active when the popup is opened, which may differ from the tab where capture began.

**Follow-up:** persist the target tab id; explicitly message/inject each intended frame; implement a true Resume control or remove the resume claim; show whether every frame acknowledged Stop. Test navigation, tab switching and same-origin multiple-tab behavior.

### P1 — raw asset privacy and memory limits

Static assets are fetched by the extension worker using same-origin credentials. The extension intentionally includes JSON and source maps, which may contain internal configuration, private paths or user-specific information. The README warns about sharing, but the JSON export cannot itself show the contents of ZIP assets.

The worker checks an asset's size after reading the full `arrayBuffer` when the server omits `Content-Length`. The nominal 8 MB per-file limit therefore does not always prevent a larger response from being buffered first.

**Follow-up:** stream-read with a hard byte cap, provide explicit JSON/source-map capture choices, and surface skipped/failed assets with reasons. Inspect ZIP contents before external sharing.

### P2 — incomplete page-world network instrumentation

The Fetch hook reads `init.body`; a body held inside a `Request` object may not be described. `sendBeacon`, service-worker/shared-worker fetches and other non-window transports are not directly instrumented by the current page hook. Browser events may partially cover them only where host permissions allow.

**Follow-up:** add value-free `sendBeacon` metadata; safely inspect cloned Request bodies within strict size limits if feasible; document worker/service-worker coverage as separate. Do not store raw payload values.

### P2 — UI semantics and delegated controls

The DOM snapshot records element structure and selected labels, not arbitrary text nodes or layout geometry. Table cell/header text is not comprehensively represented by the current `label()` filter. The click observer only emits an interaction when the target or an ancestor matches its known interactive selector; custom clickable `div` elements without role/tabindex/ARIA attributes may be missed.

**Follow-up:** capture table headers separately (not personal row data), capture a limited ancestor chain for any real click without storing full row text, and optionally add safe geometry/accessibility metadata. Keep value redaction strict.

### P2 — postMessage bridge trust

The MAIN-world/isolated-world bridge uses a predictable `window.postMessage` channel string. The portal page itself can emit messages on that channel, so the bridge should validate message shape, record kind, size and allowed fields before forwarding. Treat page-supplied bridge messages as untrusted input.

**Follow-up:** add strict schema validation and message-size limits, and make the protocol resistant to accidental page collisions. Never trust page messages as extension commands.

### P2 — coverage and redaction boundaries

Path redaction is heuristic (UUID-like, 7+ digit numeric and long opaque segments). Short identifiers and identifiers embedded in unusual path shapes can remain. UI labels and safe-looking attributes can contain personal or tax data. A route snapshot also does not enumerate every server route or every role.

**Follow-up:** add configurable sensitive-pattern redaction and a local export review step. Preserve the original raw capture locally, but generate a sanitized handoff export for an agent.

### P3 — other useful observability

The current implementation does not collect a full accessibility tree, computed CSS/layout, screenshot, inline script source, complete table contents, or every framework event handler. WebSocket/EventSource message payloads are intentionally omitted. Resource Timing is a browser performance view, not a complete network log.

**Follow-up:** consider these only when they materially improve the agent's task; broader instrumentation increases privacy, performance and maintenance risk.

## 7. Practical completeness target

Do not define success as "all site data captured." Use a measurable coverage target:

- every route visible to the authorized role has a captured page state;
- every visible navigation item has an observed destination or is explicitly marked non-navigation;
- every visible actionable control has a label, stable selector candidate, state and observed effect (or is marked untested);
- every observed API call has method, normalized endpoint, transport, triggering context and available request/response schema;
- each browser-level request lifecycle group is preserved and deduplicated;
- every asset has URL/MIME/size/path metadata, and the ZIP's file list matches it;
- every task type/status seen in the UI is represented in the coverage matrix;
- unobserved routes, roles, task types, states and operations remain explicitly unknown.

This produces an honest, reusable specification that an agent can implement against without inventing behavior.
