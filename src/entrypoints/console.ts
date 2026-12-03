import type * as Engine from "@/features/task-processing/engine-types";

export default defineUnlistedScript(() => {
  // Preserve the original injected file's Promise/completion contract.
  return (async () => {
    "use strict";

    if (window.__AVIS_EXTENSION_RUNNING__ === true) {
      console.warn("[AVIS EXTENSION] Emal artıq davam edir.");
      return;
    }
    window.__AVIS_EXTENSION_RUNNING__ = true;
    window.__AVIS_EXTENSION_STOP__ = false;

    const extensionOptions =
      window.__AVIS_EXTENSION_CONFIG__ &&
      typeof window.__AVIS_EXTENSION_CONFIG__ === "object"
        ? window.__AVIS_EXTENSION_CONFIG__
        : null;
    const extensionIntervalMs = extensionOptions
      ? Math.max(
          100,
          Math.min(60000, Number(extensionOptions.intervalMs) || 1000),
        )
      : null;

    // ============================================================
    // AVIS ATTACHMENT-DOWNLOAD + NARROW READ-ACTION POLICY
    //
    // Processing is sequential: complete one supported task before the next.
    // Unknown taskTypes are only shown in the in-page notice and are never
    // queried, downloaded, or mutated.
    //
    // AdminDocReview:
    //   Download MAIN_SIGN -> PUT review/downloaded -> verify downloaded=true
    //   -> PUT review/complete only when reviewComplete=true.
    //
    // ExamineDoc (KARG incoming execution):
    //   Download all selected attachments -> verify readTaskInfo.downloaded=true
    //   -> POST /incoming/tasks/exec/{taskId}/markAsRead with {comment:""}
    //   -> verify readTaskInfo.isRead=true.
    //
    // IntDocExamine / OutDocExamine retain their separate status and attachment
    // handling. Their mark-as-read mutations are not inferred from the KARG API.
    // sendToRead / sendForExamine (routing to other employees) is never invoked.
    // No approval, execution, registration, dispatch, or signature action runs.
    // ============================================================

    const SAFETY_POLICY = Object.freeze({
      MODE: "SEQUENTIAL_ATTACHMENT_DOWNLOADS",
      PROCESS_ONE_NOTICE_TO_COMPLETION_BEFORE_NEXT: true,
      PROCESS_ALL_MATCHING_NOTICES: true,
      NEVER_INVOKE_ACTION_KEYS: Object.freeze([
        "submitForReview",
        "submitForExamine",
        "examine",
        "sendForExamine",
        "approve",
        "sign",
        "register",
        "dispatch",
      ]),
      ENABLE_ATTACHMENT_DOWNLOADS: true,
      ENABLE_TASK_EXECUTION: false,
      ENABLE_APPROVAL: false,
      ENABLE_SIGNATURE: false,
    });

    const SUPPORTED_TASK_TYPES = new Set([
      "AdminDocReview",
      "ExamineDoc",
      "IntDocExamine",
      "OutDocExamine",
    ]);

    const CONFIG: Engine.EngineRuntimeConfig = {
      // Respect the selected task types; unknown types are always skipped.
      TASK_TYPE_FILTER: null,
      TASK_TYPE_FILTERS: extensionOptions?.taskTypes ?? null,
      MAX_TASKS: extensionOptions?.maxTasks ?? 0,

      // true = all attachments; false = main attachment, or first if no main
      DOWNLOAD_ALL_ATTACHMENTS: true,

      // Confidential files are reported as skipped, not as failures
      SKIP_CONFIDENTIAL: true,

      // Integrity and signature checks
      VERIFY_FILES: true,
      VERIFY_BDOC_SIGNATURE: true,
      REQUIRE_BDOC_SIGNATURE_VERIFICATION: true,

      // Allow ordinary binary files where deep format verification is unavailable
      ALLOW_UNVERIFIED_BINARY_DOWNLOAD: true,

      // Avoid excessive memory usage while parsing archives
      MAX_FILE_SIZE_BYTES: 250 * 1024 * 1024,
      MAX_VERIFY_SIZE_BYTES: 100 * 1024 * 1024,

      VERIFY_SERVER_STATUS: true,

      // AdminDocReview: use reviewComplete only after downloaded=true.
      MARK_ADMIN_DOC_REVIEW_AS_READ: true,

      // ExamineDoc: use the KARG markAsRead mutation only after
      // every selected attachment succeeds and readTaskInfo.downloaded=true.
      MARK_EXAMINE_DOC_AS_READ: true,

      REQUEST_RETRIES: 1,
      SERVER_STATUS_POLL_ATTEMPTS: 8,
      SERVER_STATUS_POLL_INTERVAL_MS: 650,

      // Fixed pacing interval selected by the user; no timing randomization is used.
      DOWNLOAD_DELAY_MS: extensionIntervalMs ?? 1200,
      TASK_DELAY_MS: extensionIntervalMs ?? 800,
      URL_REVOKE_DELAY_MS: 60000,
    };

    const TAG = "[AVIS V11]";
    const startedAt = new Date().toISOString();
    const taskResults: Engine.TaskResult[] = [];
    const processedTasks = new Set();

    const delay = (ms: number) =>
      new Promise((resolve) => setTimeout(resolve, ms));
    const log = (...args: unknown[]) => console.log(TAG, ...args);
    const warn = (...args: unknown[]) => console.warn(TAG, ...args);
    const fail: (message: string) => never = (message) => {
      throw new Error(message);
    };

    function safeText(value: unknown, max = 250) {
      return String(value ?? "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, max);
    }

    // ------------------------------------------------------------
    // 1. SESSION TOKEN
    // ------------------------------------------------------------

    const rawToken = localStorage.getItem("aztax-jwt");
    const token = rawToken?.match(
      /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/,
    )?.[0];

    if (!token) {
      fail("JWT tapılmadı. AVİS portalına yenidən daxil olun.");
    }

    // ------------------------------------------------------------
    // 2. WEBPACK REQUEST ID GENERATOR
    // ------------------------------------------------------------

    function getWebpackRequire(): Engine.WebpackRequire {
      const names = Object.keys(window).filter((x) =>
        x.startsWith("webpackChunk"),
      );

      for (const name of names) {
        const chunks = (window as unknown as Record<string, unknown>)[name];
        if (!Array.isArray(chunks)) continue;

        let req: Engine.WebpackRequire | undefined;
        try {
          chunks.push([
            ["karg_v3_" + Date.now()],
            {},
            (runtime: Engine.WebpackRequire) => {
              req = runtime;
            },
          ]);
        } catch {
          continue;
        }

        if (typeof req === "function") return req;
      }

      fail("Webpack runtime tapılmadı.");
    }

    const appRequire = getWebpackRequire();
    let requestModule: Engine.RequestIdModule;

    try {
      requestModule = appRequire(90205);
    } catch (error) {
      fail(
        "Request ID modulu 90205 əldə edilmədi: " + (error as Error).message,
      );
    }

    if (typeof requestModule?._3 !== "function") {
      fail("Request ID generator (90205._3) tapılmadı.");
    }

    function makeRequestId() {
      const id = String(requestModule._3());
      localStorage.setItem("X-Request-Id", id);
      return id;
    }

    // ------------------------------------------------------------
    // 3. API HELPERS — GET plus narrowly scoped read mutations
    // ------------------------------------------------------------

    async function apiGet(
      path: string,
      accept = "application/json",
      extraHeaders: Record<string, string> = {},
    ): Promise<Response> {
      let lastError: unknown;

      for (let attempt = 0; attempt <= CONFIG.REQUEST_RETRIES; attempt++) {
        const requestId = makeRequestId();
        const headers: Record<string, string> = {
          Authorization: `Bearer ${token}`,
          "x-authorization": `Bearer ${token}`,
          "X-Request-Id": requestId,
          Accept: accept,
          ...(accept !== "*/*" ? { accepts: "application/json" } : {}),
          ...extraHeaders,
        };

        try {
          const response = await fetch(new URL(path, location.origin), {
            method: "GET",
            credentials: "same-origin",
            headers,
          });

          if (
            attempt < CONFIG.REQUEST_RETRIES &&
            [429, 500, 502, 503, 504].includes(response.status)
          ) {
            await delay(900 * (attempt + 1));
            continue;
          }

          return response;
        } catch (error) {
          lastError = error;
          if (attempt >= CONFIG.REQUEST_RETRIES) throw error;
          await delay(900 * (attempt + 1));
        }
      }

      throw lastError || new Error("API sorğusu uğursuz oldu.");
    }

    async function apiJson<T>(path: string, label: string): Promise<T> {
      const response = await apiGet(path);
      if (!response.ok) fail(`${label}: HTTP ${response.status}`);

      const contentType = response.headers.get("content-type") || "";
      if (
        !contentType.includes("application/json") &&
        !contentType.includes("+json")
      ) {
        fail(
          `${label}: JSON əvəzinə ${contentType || "naməlum content-type"} alındı.`,
        );
      }

      return response.json();
    }

    // Narrowly scoped PUT helper for the two AdminDocReview operations
    // explicitly exposed by the portal's order-api bundle. No retry is used
    // for mutations to avoid accidentally repeating a state transition.
    async function apiPut(
      path: string,
      body: unknown,
      label: string,
    ): Promise<Engine.HttpMutationResult> {
      const requestId = makeRequestId();
      const headers: Record<string, string> = {
        Authorization: `Bearer ${token}`,
        "x-authorization": `Bearer ${token}`,
        "X-Request-Id": requestId,
        Accept: "application/json",
      };

      const options: RequestInit = {
        method: "PUT",
        credentials: "same-origin",
        headers,
      };

      if (body !== undefined) {
        headers["Content-Type"] = "application/json";
        options.body = JSON.stringify(body);
      }

      const response = await fetch(new URL(path, location.origin), options);
      if (!response.ok) {
        fail(`${label}: HTTP ${response.status}`);
      }

      const contentType = response.headers.get("content-type") || "";
      let data: unknown = null;

      try {
        const text = await response.text();
        if (text) {
          if (
            contentType.includes("application/json") ||
            contentType.includes("+json")
          ) {
            data = JSON.parse(text);
          } else {
            data = { responseLength: text.length };
          }
        }
      } catch {
        data = { responseParseError: true };
      }

      return {
        status: response.status,
        contentType,
        data,
      };
    }

    // Single-shot POST helper reserved for the confirmed ExamineDoc
    // markAsRead endpoint. No retry is used for state-changing requests.
    async function apiPost(
      path: string,
      body: unknown,
      label: string,
    ): Promise<Engine.HttpMutationResult> {
      const requestId = makeRequestId();
      const headers: Record<string, string> = {
        Authorization: `Bearer ${token}`,
        "x-authorization": `Bearer ${token}`,
        "X-Request-Id": requestId,
        Accept: "application/json",
        "Content-Type": "application/json",
      };

      const response = await fetch(new URL(path, location.origin), {
        method: "POST",
        credentials: "same-origin",
        headers,
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        fail(`${label}: HTTP ${response.status}`);
      }

      const contentType = response.headers.get("content-type") || "";
      let data: unknown = null;

      try {
        const text = await response.text();
        if (text) {
          if (
            contentType.includes("application/json") ||
            contentType.includes("+json")
          ) {
            data = JSON.parse(text);
          } else {
            data = { responseLength: text.length };
          }
        }
      } catch {
        data = { responseParseError: true };
      }

      return {
        status: response.status,
        contentType,
        data,
      };
    }

    // biome-ignore lint/correctness/noUnusedVariables: Retain the upstream helper for exact runtime parity.
    async function optionalApiJson<T>(path: string, label: string) {
      try {
        return { data: await apiJson<T>(path, label), error: null };
      } catch (error) {
        warn(label, (error as Error).message);
        return { data: null, error: (error as Error).message };
      }
    }

    // ------------------------------------------------------------
    // 4. TASK DISCOVERY: DOM + REACT ROW PROPS
    // ------------------------------------------------------------

    function parseTaskKey(
      key: unknown,
      row: HTMLElement | null,
      source: string,
    ): Engine.DiscoveredTask | null {
      if (typeof key !== "string") return null;
      const parts = key.split("#");
      if (parts.length < 4) return null;

      const [taskType, documentId, taskId, taskStatus] = parts;
      if (!taskType || !documentId || !taskId || !taskStatus) return null;

      const title =
        row
          ?.querySelector?.<HTMLElement>('[data-testid^="name-"]')
          ?.innerText?.trim() ||
        row?.innerText?.trim()?.split("\n")?.[0] ||
        "Adsız sənəd";

      const rowElement =
        row?.closest?.<HTMLElement>("[data-row-key]") ||
        row?.closest?.<HTMLElement>("tr,[role='row']") ||
        row ||
        null;

      return {
        taskType,
        documentId,
        taskId,
        taskStatus,
        title,
        source,
        rowElement,
      };
    }

    function readReactTaskKeys(element: HTMLElement): string[] {
      const found: string[] = [];
      const ownKeys = Object.keys(element || {});

      for (const key of ownKeys) {
        if (key.startsWith("__reactProps$")) {
          const props = (
            element as unknown as Record<
              string,
              Engine.ReactRowProps | undefined
            >
          )[key];
          if (props?.["data-row-key"]) {
            found.push(props["data-row-key"] as string);
          }
          if (typeof props?.rowKey === "string") found.push(props.rowKey);
          if (typeof props?.recordKey === "string") found.push(props.recordKey);
        }

        if (key.startsWith("__reactFiber$")) {
          let fiber = (
            element as unknown as Record<
              string,
              Engine.ReactFiber | null | undefined
            >
          )[key];
          for (
            let depth = 0;
            fiber && depth < 6;
            depth++, fiber = fiber.return
          ) {
            const props = fiber.memoizedProps || fiber.pendingProps;
            if (!props) continue;
            if (typeof props["data-row-key"] === "string")
              found.push(props["data-row-key"] as string);
            if (typeof props.rowKey === "string") found.push(props.rowKey);
            if (typeof props.recordKey === "string")
              found.push(props.recordKey);
          }
        }
      }

      return [...new Set(found)];
    }

    const candidateElements = new Set([
      ...document.querySelectorAll<HTMLElement>("[data-row-key]"),
      ...document.querySelectorAll<HTMLElement>(
        "tr,[role='row'],[data-testid^='row-']",
      ),
    ]);

    const discovered: Engine.DiscoveredTask[] = [];
    const seenKeys = new Set();

    for (const element of candidateElements) {
      const keys = [];
      const domKey = element.getAttribute?.("data-row-key");
      if (domKey) keys.push(domKey);
      keys.push(...readReactTaskKeys(element));

      // React props can be attached to a child or a parent row container.
      let parent = element.parentElement;
      for (
        let depth = 0;
        parent && depth < 3;
        depth++, parent = parent.parentElement
      ) {
        const parentKey = parent.getAttribute?.("data-row-key");
        if (parentKey) keys.push(parentKey);
        keys.push(...readReactTaskKeys(parent));
      }

      for (const key of keys) {
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        const task = parseTaskKey(key, element, "DOM/React row key");
        if (task) discovered.push(task);
      }
    }

    const eligibleTasks = discovered.filter(
      (task) => task.taskType && task.documentId && task.taskId,
    );

    const uniqueTasks = [
      ...new Map(eligibleTasks.map((task) => [task.taskId, task])).values(),
    ];

    const supportedTasks = uniqueTasks.filter((task) =>
      SUPPORTED_TASK_TYPES.has(task.taskType),
    );

    const unsupportedTasks = uniqueTasks.filter(
      (task) => !SUPPORTED_TASK_TYPES.has(task.taskType),
    );

    const unknownTypeSummary = [
      ...new Set(unsupportedTasks.map((task) => task.taskType)),
    ].map((taskType) => {
      const items = unsupportedTasks.filter(
        (task) => task.taskType === taskType,
      );

      return {
        taskType,
        count: items.length,
        examples: items.slice(0, 4).map((task) => task.title),
      };
    });

    const selectedTaskTypeSet = Array.isArray(CONFIG.TASK_TYPE_FILTERS)
      ? new Set(CONFIG.TASK_TYPE_FILTERS)
      : CONFIG.TASK_TYPE_FILTER
        ? new Set([CONFIG.TASK_TYPE_FILTER])
        : null;

    const selectedSupportedTasks = selectedTaskTypeSet
      ? supportedTasks.filter((task) => selectedTaskTypeSet.has(task.taskType))
      : supportedTasks;

    const tasks =
      CONFIG.MAX_TASKS > 0
        ? selectedSupportedTasks.slice(0, CONFIG.MAX_TASKS)
        : selectedSupportedTasks;

    // Keep unknown task types out of every processing queue and expose the
    // discovery summary for diagnostics without sending requests for them.
    window.__AVIS_V8_UNKNOWN_TYPES__ = unknownTypeSummary;

    function showUnknownTaskTypeNotice(
      unknownGroups: Engine.UnknownTaskGroup[],
      supportedCount: number,
    ) {
      if (!unknownGroups.length) return;

      const oldNotice = document.getElementById("avis-unknown-tasktype-notice");
      oldNotice?.remove();

      const panel = document.createElement("section");
      panel.id = "avis-unknown-tasktype-notice";
      panel.setAttribute("role", "alert");
      panel.setAttribute("aria-live", "assertive");

      panel.style.cssText = [
        "position:fixed",
        "top:18px",
        "right:18px",
        "z-index:2147483647",
        "width:min(440px,calc(100vw - 36px))",
        "max-height:calc(100vh - 36px)",
        "overflow:auto",
        "box-sizing:border-box",
        "padding:18px",
        "border:1px solid #d97706",
        "border-left:6px solid #d97706",
        "border-radius:12px",
        "background:#fffdf5",
        "color:#292524",
        "box-shadow:0 12px 36px rgba(0,0,0,.24)",
        "font:14px/1.45 Arial,sans-serif",
      ].join(";");

      const header = document.createElement("div");
      header.style.cssText =
        "display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:8px";

      const heading = document.createElement("strong");
      heading.textContent = "Yeni bildiriş növü aşkarlandı";
      heading.style.cssText = "font-size:16px;line-height:1.3";

      const close = document.createElement("button");
      close.type = "button";
      close.textContent = "Bağla";
      close.setAttribute("aria-label", "Bildirişi bağla");
      close.style.cssText =
        "border:0;border-radius:6px;padding:6px 9px;background:#e7e5e4;color:#292524;cursor:pointer;font-weight:600";
      close.addEventListener("click", () => panel.remove());

      header.append(heading, close);
      panel.appendChild(header);

      const message = document.createElement("p");
      message.textContent =
        "Bu taskType-lar tanınmır. Onlar üçün heç bir sorğu göndərilməyəcək və heç bir əməliyyat aparılmayacaq.";
      message.style.cssText = "margin:0 0 12px";
      panel.appendChild(message);

      const list = document.createElement("ul");
      list.style.cssText = "margin:0 0 12px;padding-left:20px";

      for (const group of unknownGroups) {
        const item = document.createElement("li");
        item.style.cssText = "margin:0 0 9px";

        const type = document.createElement("code");
        type.textContent = group.taskType;
        type.style.cssText =
          "font-weight:700;color:#9a3412;overflow-wrap:anywhere";

        const count = document.createElement("span");
        count.textContent = " — " + group.count + " bildiriş";
        item.append(type, count);

        if (group.examples.length) {
          const examples = document.createElement("div");
          examples.textContent = "Nümunə: " + group.examples.join(" ; ");
          examples.style.cssText =
            "margin-top:3px;color:#57534e;font-size:12px";
          item.appendChild(examples);
        }

        list.appendChild(item);
      }

      panel.appendChild(list);

      const footer = document.createElement("p");
      footer.textContent =
        "Tanınmış 4 növə aid " +
        supportedCount +
        " bildiriş emal ediləcək. Naməlum növlərə aid " +
        unknownGroups.reduce((sum, group) => sum + group.count, 0) +
        " bildiriş ötürülüb.";
      footer.style.cssText =
        "margin:0;padding-top:10px;border-top:1px solid #e7e5e4;font-weight:600";
      panel.appendChild(footer);

      document.body.appendChild(panel);
    }

    showUnknownTaskTypeNotice(unknownTypeSummary, tasks.length);

    console.table(
      supportedTasks.map((task) => ({
        title: task.title,
        taskType: task.taskType,
        documentId: task.documentId,
        taskId: task.taskId,
        status: task.taskStatus,
      })),
    );

    log("Tapılan tapşırıq sətrləri:", discovered.length);
    log("Dəstəklənən tapşırıqlar:", supportedTasks.length);
    log("Emal ediləcək:", tasks.length);

    if (!tasks.length && !unsupportedTasks.length) {
      const detailHint = location.pathname.includes("incoming-document")
        ? "Hazırda sənədin detal səhifəsindəsiniz. Tapşırıqlarım cədvəlinə qayıdın və ya həmin tapşırığın siyahı sətrini DOM-da görünən edin."
        : "Səhifədə data-row-key tapılmadı. Tapşırıqlarım cədvəlinin tam yükləndiyini yoxlayın.";
      fail(
        "Səhifədə yoxlanıla bilən tapşırıq sətri aşkar edilmədi. " + detailHint,
      );
    }

    if (!tasks.length && unsupportedTasks.length) {
      log(
        "Dəstəklənən taskType yoxdur. Naməlum növlər heç bir əməliyyata daxil edilmədən ötürüləcək.",
      );
    }

    // ------------------------------------------------------------
    // 5. BYTE / HASH / BASE64 UTILITIES
    // ------------------------------------------------------------

    const CRC_TABLE = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      CRC_TABLE[n] = c >>> 0;
    }

    function crc32(bytes: Engine.ByteArray) {
      let crc = 0xffffffff;
      for (const byte of bytes) {
        crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
      }
      return (crc ^ 0xffffffff) >>> 0;
    }

    const toHex = (value: number) => value.toString(16).padStart(8, "0");
    const bytesToHex = (bytes: Engine.ByteArray) =>
      [...bytes].map((value) => value.toString(16).padStart(2, "0")).join("");

    function bytesToBase64(bytes: Engine.ByteArray) {
      let binary = "";
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
      }
      return btoa(binary);
    }

    function base64ToBytes(value: string | null) {
      const clean = String(value || "").replace(/\s/g, "");
      const binary = atob(clean);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return bytes;
    }

    function bytesToBase64Url(bytes: Engine.ByteArray) {
      return bytesToBase64(bytes)
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/g, "");
    }

    async function digestBytes(bytes: Engine.ByteArray, algorithm: string) {
      const result = await crypto.subtle.digest(algorithm, bytes);
      return new Uint8Array(result);
    }

    // ------------------------------------------------------------
    // 6. XML CANONICALIZATION 1.0 (inclusive, without comments)
    // ------------------------------------------------------------

    const XMLNS_NS = "http://www.w3.org/2000/xmlns/";
    const XML_NS = "http://www.w3.org/XML/1998/namespace";

    function escapeXmlText(value: unknown) {
      return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\r/g, "&#xD;");
    }

    function escapeXmlAttribute(value: unknown) {
      return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/"/g, "&quot;")
        .replace(/\t/g, "&#x9;")
        .replace(/\n/g, "&#xA;")
        .replace(/\r/g, "&#xD;");
    }

    function getInScopeNamespaces(element: Element) {
      const chain: Element[] = [];
      for (
        let node: Node | null = element;
        node && node.nodeType === 1;
        node = node.parentNode
      ) {
        chain.unshift(node as Element);
      }

      const namespaces = new Map([
        ["", ""],
        ["xml", XML_NS],
      ]);

      for (const node of chain) {
        for (const attr of [...node.attributes]) {
          if (
            attr.namespaceURI === XMLNS_NS ||
            attr.name === "xmlns" ||
            attr.name.startsWith("xmlns:")
          ) {
            const prefix = attr.name === "xmlns" ? "" : attr.localName;
            namespaces.set(prefix, attr.value);
          }
        }
      }

      return namespaces;
    }

    function inheritedXmlAttributes(element: Element) {
      const chain: Element[] = [];
      for (
        let node = element.parentNode;
        node && node.nodeType === 1;
        node = node.parentNode
      ) {
        chain.unshift(node as Element);
      }

      const inherited = new Map<string, string>();
      for (const node of chain) {
        for (const attr of [...node.attributes]) {
          if (attr.namespaceURI === XML_NS && attr.name !== "xmlns") {
            inherited.set(attr.name, attr.value);
          }
        }
      }
      return inherited;
    }

    function canonicalizeXml(rootNode: Element | null | undefined) {
      if (!rootNode || rootNode.nodeType !== 1) {
        throw new Error("C14N üçün XML element tapılmadı.");
      }

      const initialRendered = new Map([
        ["", ""],
        ["xml", XML_NS],
      ]);
      const inheritedXml = inheritedXmlAttributes(rootNode);

      function serializeElement(
        element: Element,
        renderedNamespaces: Map<string, string>,
        isApex = false,
      ): string {
        const inScope = getInScopeNamespaces(element);
        const declarations: [string, string][] = [];

        for (const [prefix, uri] of inScope.entries()) {
          if (prefix === "xml" || prefix === "xmlns") continue;
          const previous = renderedNamespaces.has(prefix)
            ? renderedNamespaces.get(prefix)
            : null;
          if (previous !== uri) declarations.push([prefix, uri]);
        }

        declarations.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));

        const renderedNext = new Map(renderedNamespaces);
        for (const [prefix, uri] of declarations) renderedNext.set(prefix, uri);

        const attrs: Engine.CanonicalXmlAttribute[] = [];
        if (isApex && inheritedXml.size) {
          for (const [name, value] of inheritedXml.entries()) {
            if (!element.hasAttribute(name))
              attrs.push({
                name,
                value,
                namespaceURI: XML_NS,
                localName: name.split(":").pop()!,
              });
          }
        }

        for (const attr of [...element.attributes]) {
          if (
            attr.namespaceURI === XMLNS_NS ||
            attr.name === "xmlns" ||
            attr.name.startsWith("xmlns:")
          )
            continue;
          attrs.push({
            name: attr.name,
            value: attr.value,
            namespaceURI: attr.namespaceURI || "",
            localName: attr.localName || attr.name,
          });
        }

        attrs.sort((a, b) => {
          const au = a.namespaceURI || "";
          const bu = b.namespaceURI || "";
          if (au !== bu) return au < bu ? -1 : 1;
          if (a.localName !== b.localName)
            return a.localName < b.localName ? -1 : 1;
          return 0;
        });

        let output = "<" + element.nodeName;
        for (const [prefix, uri] of declarations) {
          const name = prefix ? `xmlns:${prefix}` : "xmlns";
          output += ` ${name}="${escapeXmlAttribute(uri)}"`;
        }
        for (const attr of attrs) {
          output += ` ${attr.name}="${escapeXmlAttribute(attr.value)}"`;
        }
        output += ">";

        for (const child of [...element.childNodes]) {
          if (child.nodeType === 1) {
            output += serializeElement(child as Element, renderedNext, false);
          } else if (child.nodeType === 3 || child.nodeType === 4) {
            output += escapeXmlText(child.nodeValue || "");
          } else if (child.nodeType === 7) {
            const data = child.nodeValue || "";
            output += data
              ? `<?${child.nodeName} ${data}?>`
              : `<?${child.nodeName}?>`;
          }
          // C14N without comments: nodeType 8 is intentionally omitted.
        }

        output += `</${element.nodeName}>`;
        return output;
      }

      return serializeElement(rootNode, initialRendered, true);
    }

    // ------------------------------------------------------------
    // 7. MINIMAL DER PARSER: compare certificate RSA key to XML key
    // ------------------------------------------------------------

    function readDer(
      bytes: Engine.ByteArray,
      offset: number,
    ): Engine.DerElement {
      if (offset >= bytes.length) throw new Error("DER sərhəd xətası.");
      const tag = bytes[offset++]!;
      if (offset >= bytes.length) throw new Error("DER length yoxdur.");
      let length = bytes[offset++]!;

      if (length & 0x80) {
        const count = length & 0x7f;
        if (!count || count > 4 || offset + count > bytes.length)
          throw new Error("DER length formatı dəstəklənmir.");
        length = 0;
        for (let i = 0; i < count; i++)
          length = length * 256 + bytes[offset++]!;
      }

      const start = offset;
      const end = start + length;
      if (end > bytes.length) throw new Error("DER element sərhəddən çıxır.");
      return { tag, start, end, next: end };
    }

    function derChildren(bytes: Engine.ByteArray, parent: Engine.DerElement) {
      const out = [];
      let offset = parent.start;
      while (offset < parent.end) {
        const item = readDer(bytes, offset);
        if (item.end > parent.end)
          throw new Error("DER child sərhədi yanlışdır.");
        out.push(item);
        offset = item.next;
      }
      return out;
    }

    function normalizeInteger(bytes: Engine.ByteArray) {
      let start = 0;
      while (start < bytes.length - 1 && bytes[start] === 0) start++;
      return bytes.slice(start);
    }

    function certificateRsaKey(certDer: Engine.ByteArray) {
      const outer = readDer(certDer, 0);
      if (outer.tag !== 0x30)
        throw new Error("X509 Certificate SEQUENCE tapılmadı.");
      const outerParts = derChildren(certDer, outer);
      const tbs = outerParts[0];
      if (!tbs || tbs.tag !== 0x30)
        throw new Error("TBSCertificate tapılmadı.");

      const tbsParts = derChildren(certDer, tbs);
      let index = 0;
      if (tbsParts[index]?.tag === 0xa0) index++;
      // serial, signature, issuer, validity, subject -> SPKI
      index += 5;
      const spki = tbsParts[index];
      if (!spki || spki.tag !== 0x30)
        throw new Error("SubjectPublicKeyInfo tapılmadı.");

      const spkiParts = derChildren(certDer, spki);
      const bitString = spkiParts[1];
      if (
        !bitString ||
        bitString.tag !== 0x03 ||
        bitString.start >= bitString.end
      ) {
        throw new Error("Certificate RSA BIT STRING tapılmadı.");
      }

      const unusedBits = certDer[bitString.start];
      if (unusedBits !== 0)
        throw new Error("RSA BIT STRING unused bits sıfır deyil.");

      const rsaBytes = certDer.slice(bitString.start + 1, bitString.end);
      const rsaSeq = readDer(rsaBytes, 0);
      if (rsaSeq.tag !== 0x30)
        throw new Error("RSAPublicKey SEQUENCE tapılmadı.");
      const rsaParts = derChildren(rsaBytes, rsaSeq);
      if (
        rsaParts.length < 2 ||
        rsaParts[0]!.tag !== 0x02 ||
        rsaParts[1]!.tag !== 0x02
      ) {
        throw new Error("RSA modulus/exponent tapılmadı.");
      }

      return {
        modulus: normalizeInteger(
          rsaBytes.slice(rsaParts[0]!.start, rsaParts[0]!.end),
        ),
        exponent: normalizeInteger(
          rsaBytes.slice(rsaParts[1]!.start, rsaParts[1]!.end),
        ),
      };
    }

    function equalBytes(
      a: Engine.ByteArray | null,
      b: Engine.ByteArray | null,
    ) {
      if (!a || !b || a.length !== b.length) return false;
      let mismatch = 0;
      for (let i = 0; i < a.length; i++) mismatch |= a[i]! ^ b[i]!;
      return mismatch === 0;
    }

    function findById(xmlDoc: Document, id: string) {
      return (
        [...xmlDoc.getElementsByTagName("*")].find(
          (element) =>
            element.getAttribute("Id") === id ||
            element.getAttribute("ID") === id ||
            element.getAttribute("id") === id ||
            element.getAttributeNS(
              "http://www.w3.org/XML/1998/namespace",
              "id",
            ) === id,
        ) || null
      );
    }

    function findDescendant(
      parent: Element | Document | null | undefined,
      localName: string,
      namespaceURI: string | null = null,
    ) {
      if (!parent) return null;
      return (
        [...parent.getElementsByTagName("*")].find(
          (element) =>
            element.localName === localName &&
            (!namespaceURI || element.namespaceURI === namespaceURI),
        ) || null
      );
    }

    // ------------------------------------------------------------
    // 8. BDOC SIGNATURE AND REFERENCE VERIFICATION
    // ------------------------------------------------------------

    async function verifyBdocSignature(
      extracted: Map<string, Engine.ByteArray>,
    ): Promise<Engine.BdocSignatureResult> {
      const DS_NS = "http://www.w3.org/2000/09/xmldsig#";
      const XADES_NS = "http://uri.etsi.org/01903/v1.3.2#";
      const SHA512_URI = "http://www.w3.org/2001/04/xmlenc#sha512";
      const SHA256_URI = "http://www.w3.org/2001/04/xmlenc#sha256";
      const C14N_URI = "http://www.w3.org/TR/2001/REC-xml-c14n-20010315";
      const RSA_SHA512_URI =
        "http://www.w3.org/2001/04/xmldsig-more#rsa-sha512";

      const signatureName = [...extracted.keys()].find((name) =>
        /^META-INF\/signature.*\.xml$/i.test(name),
      );
      if (!signatureName) {
        return {
          verified: false,
          status: "INVALID",
          error: "Signature XML tapılmadı.",
        };
      }

      const signatureXmlBytes = extracted.get(signatureName);
      const signatureXML = new TextDecoder("utf-8").decode(signatureXmlBytes);
      const xmlDoc = new DOMParser().parseFromString(
        signatureXML,
        "application/xml",
      );
      if (xmlDoc.getElementsByTagName("parsererror").length) {
        return {
          verified: false,
          status: "INVALID",
          error: "Signature XML parse xətası.",
        };
      }

      const signature = [
        ...xmlDoc.getElementsByTagNameNS(DS_NS, "Signature"),
      ][0];
      const signedInfo = [
        ...xmlDoc.getElementsByTagNameNS(DS_NS, "SignedInfo"),
      ][0];
      const signatureValueElement = [
        ...xmlDoc.getElementsByTagNameNS(DS_NS, "SignatureValue"),
      ][0];
      const rsaKeyValue = [
        ...xmlDoc.getElementsByTagNameNS(DS_NS, "RSAKeyValue"),
      ][0];
      const certificateElement = [
        ...xmlDoc.getElementsByTagNameNS(DS_NS, "X509Certificate"),
      ][0];

      if (
        !signature ||
        !signedInfo ||
        !signatureValueElement ||
        !rsaKeyValue ||
        !certificateElement
      ) {
        return {
          verified: false,
          status: "INVALID",
          error:
            "Signature, SignedInfo, SignatureValue, RSAKeyValue və ya X509Certificate çatışmır.",
        };
      }

      const canonicalizationMethod =
        findDescendant(
          signedInfo,
          "CanonicalizationMethod",
          DS_NS,
        )?.getAttribute("Algorithm") || null;
      const signatureMethod =
        findDescendant(signedInfo, "SignatureMethod", DS_NS)?.getAttribute(
          "Algorithm",
        ) || null;

      if (canonicalizationMethod !== C14N_URI) {
        return {
          verified: false,
          status: "NOT_VERIFIED",
          error: "Dəstəklənməyən C14N: " + canonicalizationMethod,
        };
      }
      if (signatureMethod !== RSA_SHA512_URI) {
        return {
          verified: false,
          status: "NOT_VERIFIED",
          error: "Dəstəklənməyən signature method: " + signatureMethod,
        };
      }

      const modulusElement = findDescendant(rsaKeyValue, "Modulus", DS_NS);
      const exponentElement = findDescendant(rsaKeyValue, "Exponent", DS_NS);
      if (!modulusElement || !exponentElement) {
        return {
          verified: false,
          status: "INVALID",
          error: "RSA modulus/exponent tapılmadı.",
        };
      }

      const modulus = normalizeInteger(
        base64ToBytes(modulusElement.textContent),
      );
      const exponent = normalizeInteger(
        base64ToBytes(exponentElement.textContent),
      );
      const certDer = base64ToBytes(certificateElement.textContent);
      const certKey = certificateRsaKey(certDer);
      const certificateKeyMatches =
        equalBytes(modulus, certKey.modulus) &&
        equalBytes(exponent, certKey.exponent);

      const referenceResults = [];
      const references = [...signedInfo.children].filter(
        (element) => element.localName === "Reference",
      );

      for (const reference of references) {
        const uri = reference.getAttribute("URI") || "";
        const digestMethod = findDescendant(reference, "DigestMethod", DS_NS);
        const digestValue = findDescendant(reference, "DigestValue", DS_NS);
        const algorithm = digestMethod?.getAttribute("Algorithm") || null;
        const expected = (digestValue?.textContent || "").replace(/\s/g, "");
        const transforms = findDescendant(reference, "Transforms", DS_NS);

        let sourceBytes = null;
        let status = "NOT_VERIFIED";
        let actual: string | null = null;
        let reason: string | null = null;

        if (!expected) {
          status = "INVALID";
          reason = "DigestValue boşdur.";
        } else if (transforms) {
          reason =
            "Transforms mövcuddur; bu versiyada yalnız transforms-suz C14N dəstəklənir.";
        } else if (uri.startsWith("#")) {
          const target = findById(xmlDoc, uri.slice(1));
          if (!target) {
            status = "INVALID";
            reason = "Fragment URI target tapılmadı.";
          } else {
            sourceBytes = new TextEncoder().encode(canonicalizeXml(target));
          }
        } else if (uri) {
          let path: string;
          try {
            path = decodeURIComponent(uri.replace(/^\/+/, ""));
          } catch {
            path = uri.replace(/^\/+/, "");
          }
          sourceBytes = extracted.get(path) || null;
          if (!sourceBytes) {
            status = "INVALID";
            reason = "Reference faylı arxivdə tapılmadı: " + path;
          }
        } else {
          reason = "Boş URI dəstəklənmir.";
        }

        if (sourceBytes) {
          let digestAlgorithm: string | undefined;
          if (algorithm === SHA512_URI) digestAlgorithm = "SHA-512";
          else if (algorithm === SHA256_URI) digestAlgorithm = "SHA-256";
          else reason = "Dəstəklənməyən digest algorithm: " + algorithm;

          if (digestAlgorithm) {
            const digest = await digestBytes(sourceBytes, digestAlgorithm);
            actual = bytesToBase64(digest);
            status = actual === expected ? "VALID" : "INVALID";
            if (status === "INVALID")
              reason = "Hesablanmış digest DigestValue ilə uyğun gəlmir.";
          }
        }

        referenceResults.push({
          uri,
          algorithm,
          status,
          expectedDigest: expected,
          actualDigest: actual,
          reason,
        });
      }

      // XAdES SigningCertificate digest: SHA-512 over signer certificate DER.
      const signingCertDigestElement = findDescendant(
        xmlDoc,
        "SigningCertificate",
        XADES_NS,
      );
      const certDigestMethod = signingCertDigestElement
        ? findDescendant(signingCertDigestElement, "DigestMethod", DS_NS)
        : null;
      const certDigestValue = signingCertDigestElement
        ? findDescendant(signingCertDigestElement, "DigestValue", DS_NS)
        : null;

      let certificateDigestStatus = "NOT_VERIFIED";
      if (certDigestMethod && certDigestValue) {
        const certAlgorithm = certDigestMethod.getAttribute("Algorithm");
        if (certAlgorithm === SHA512_URI) {
          const actualCertDigest = bytesToBase64(
            await digestBytes(certDer, "SHA-512"),
          );
          const expectedCertDigest = certDigestValue.textContent!.replace(
            /\s/g,
            "",
          );
          certificateDigestStatus =
            actualCertDigest === expectedCertDigest ? "VALID" : "INVALID";
        }
      }

      const canonicalSignedInfo = new TextEncoder().encode(
        canonicalizeXml(signedInfo),
      );
      const signatureBytes = base64ToBytes(signatureValueElement.textContent);

      const jwk = {
        kty: "RSA",
        n: bytesToBase64Url(modulus),
        e: bytesToBase64Url(exponent),
        alg: "RS512",
        ext: true,
      };

      const publicKey = await crypto.subtle.importKey(
        "jwk",
        jwk,
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-512" },
        false,
        ["verify"],
      );

      const rsaVerified = await crypto.subtle.verify(
        { name: "RSASSA-PKCS1-v1_5" },
        publicKey,
        signatureBytes,
        canonicalSignedInfo,
      );

      const referencesValid =
        referenceResults.length > 0 &&
        referenceResults.every((result) => result.status === "VALID");

      const verified =
        rsaVerified &&
        certificateKeyMatches &&
        certificateDigestStatus === "VALID" &&
        referencesValid;

      return {
        verified,
        status: verified ? "VALID" : "INVALID",
        signatureName,
        canonicalizationMethod,
        signatureMethod,
        rsaSignatureVerified: rsaVerified,
        certificatePublicKeyMatchesRSAKeyValue: certificateKeyMatches,
        certificateDigestStatus,
        referenceResults,
        signatureValueLength: signatureBytes.length,
        rsaModulusBits: modulus.length * 8,
        certificateTrustChainVerified: false,
        revocationStatus: "NOT_CHECKED_IN_V3",
        limitation:
          "RSA imzası və daxili digest-lər yoxlanılır. Sertifikat zəncirinin tam etibarı və canlı OCSP/CRL statusu bu skriptin yoxlamasına daxil deyil.",
      };
    }

    // ------------------------------------------------------------
    // 9. ZIP / BDOC ANALYZER
    // ------------------------------------------------------------

    async function inspectZip(
      blob: Blob,
      fileName: string,
    ): Promise<Engine.FileVerification> {
      if (blob.size > CONFIG.MAX_VERIFY_SIZE_BYTES) {
        const isBdocExtension = /\.(adoc|bdoc)$/i.test(fileName);
        return {
          valid: isBdocExtension ? false : null,
          type: isBdocExtension
            ? "BDOC_NOT_DEEP_VERIFIED"
            : "ZIP_NOT_DEEP_VERIFIED",
          error: `Arxiv ${CONFIG.MAX_VERIFY_SIZE_BYTES} baytlıq yoxlama limitini keçir; BDOC üçün dərin yoxlama aparılmadı.`,
        };
      }

      const buffer = await blob.arrayBuffer();
      const view = new DataView(buffer);

      const u16 = (p: number) => {
        if (p < 0 || p + 2 > buffer.byteLength)
          fail("ZIP UINT16 sərhəd xətası.");
        return view.getUint16(p, true);
      };
      const u32 = (p: number) => {
        if (p < 0 || p + 4 > buffer.byteLength)
          fail("ZIP UINT32 sərhəd xətası.");
        return view.getUint32(p, true);
      };

      let eocd = -1;
      for (
        let i = buffer.byteLength - 22;
        i >= Math.max(0, buffer.byteLength - 65557);
        i--
      ) {
        if (i + 22 <= buffer.byteLength && u32(i) === 0x06054b50) {
          const commentLength = u16(i + 20);
          if (i + 22 + commentLength === buffer.byteLength) {
            eocd = i;
            break;
          }
        }
      }

      if (eocd < 0) fail("ZIP EOCD tapılmadı.");

      const disk = u16(eocd + 4);
      const centralDisk = u16(eocd + 6);
      const entriesOnDisk = u16(eocd + 8);
      const totalEntries = u16(eocd + 10);
      const centralSize = u32(eocd + 12);
      const centralOffset = u32(eocd + 16);

      if (
        disk !== 0 ||
        centralDisk !== 0 ||
        entriesOnDisk !== totalEntries ||
        totalEntries === 0xffff ||
        centralSize === 0xffffffff ||
        centralOffset === 0xffffffff
      ) {
        fail("ZIP64 və ya multi-disk ZIP dəstəklənmir.");
      }
      if (centralOffset + centralSize > eocd)
        fail("ZIP Central Directory sərhəd xətası.");

      const decoder = new TextDecoder("utf-8");
      const entries: Engine.ZipEntry[] = [];
      const names = new Set();
      let offset = centralOffset;

      for (let i = 0; i < totalEntries; i++) {
        if (offset + 46 > buffer.byteLength || u32(offset) !== 0x02014b50) {
          fail("Central Directory entry xətası.");
        }

        const flags = u16(offset + 8);
        const method = u16(offset + 10);
        const expectedCRC = u32(offset + 16);
        const compressedSize = u32(offset + 20);
        const uncompressedSize = u32(offset + 24);
        const nameLength = u16(offset + 28);
        const extraLength = u16(offset + 30);
        const commentLength = u16(offset + 32);
        const localOffset = u32(offset + 42);

        if (
          compressedSize === 0xffffffff ||
          uncompressedSize === 0xffffffff ||
          localOffset === 0xffffffff
        ) {
          fail("ZIP64 entry aşkarlandı.");
        }
        if (flags & 1) fail("Şifrələnmiş ZIP entry dəstəklənmir.");

        const nameBytes = new Uint8Array(buffer, offset + 46, nameLength);
        const name = decoder.decode(nameBytes);
        if (names.has(name))
          fail("ZIP daxilində təkrarlanan fayl adı: " + name);
        names.add(name);

        entries.push({
          name,
          flags,
          method,
          expectedCRC,
          compressedSize,
          uncompressedSize,
          localOffset,
        });
        offset += 46 + nameLength + extraLength + commentLength;
      }

      if (offset !== centralOffset + centralSize) {
        fail("Central Directory ölçüsü entry-lərlə uyğun gəlmir.");
      }

      const extracted = new Map<string, Engine.ByteArray>();
      const integrity: Engine.ZipIntegrity[] = [];

      for (const entry of entries) {
        const p = entry.localOffset;
        if (p + 30 > buffer.byteLength || u32(p) !== 0x04034b50) {
          fail("Local ZIP header xətası: " + entry.name);
        }

        const localMethod = u16(p + 8);
        const localFlags = u16(p + 6);
        const localNameLength = u16(p + 26);
        const localExtraLength = u16(p + 28);
        const localName = decoder.decode(
          new Uint8Array(buffer, p + 30, localNameLength),
        );

        if (
          localName !== entry.name ||
          localMethod !== entry.method ||
          (localFlags ^ entry.flags) & 1
        ) {
          fail(
            "Local və Central Directory header-ləri uyğun deyil: " + entry.name,
          );
        }

        const start = p + 30 + localNameLength + localExtraLength;
        const end = start + entry.compressedSize;
        if (end > buffer.byteLength)
          fail("ZIP entry sərhəddən kənara çıxır: " + entry.name);

        const compressed = blob.slice(start, end);
        let bytes: Engine.ByteArray;

        if (entry.method === 0) {
          bytes = new Uint8Array(await compressed.arrayBuffer());
        } else if (entry.method === 8) {
          if (typeof DecompressionStream === "undefined")
            fail("DecompressionStream dəstəklənmir.");
          const stream = compressed
            .stream()
            .pipeThrough(new DecompressionStream("deflate-raw"));
          bytes = new Uint8Array(await new Response(stream).arrayBuffer());
        } else {
          fail("Dəstəklənməyən ZIP compression method: " + entry.method);
        }

        if (bytes.length !== entry.uncompressedSize)
          fail("ZIP fayl ölçüsü uyğun deyil: " + entry.name);
        const actualCRC = crc32(bytes);
        if (actualCRC !== entry.expectedCRC)
          fail("CRC32 uyğun deyil: " + entry.name);

        extracted.set(entry.name, bytes);
        integrity.push({
          name: entry.name,
          size: bytes.length,
          crc32: toHex(entry.expectedCRC),
          status: "VALID",
        });
      }

      const mimeBytes = extracted.get("mimetype");
      const mimeType = mimeBytes ? decoder.decode(mimeBytes).trim() : null;
      const isBdoc = mimeType === "application/vnd.bdoc-1.0";

      if (!isBdoc) {
        return {
          valid: integrity.every((item) => item.status === "VALID"),
          type: "ZIP",
          mimeType,
          entries: integrity,
          cryptoSignatureVerified: false,
          signature: null,
        };
      }

      if (!CONFIG.VERIFY_BDOC_SIGNATURE) {
        return {
          valid: false,
          type: "BDOC",
          mimeType,
          entries: integrity,
          cryptoSignatureVerified: false,
          error: "BDOC kriptoqrafik imza yoxlaması konfiqurasiyada söndürülüb.",
        };
      }

      const signature = await verifyBdocSignature(extracted);
      const valid =
        integrity.every((item) => item.status === "VALID") &&
        signature.verified === true;

      return {
        valid,
        type: "BDOC",
        mimeType,
        entries: integrity,
        signature,
        cryptoSignatureVerified: signature.verified === true,
        certificateTrustChainVerified: false,
      };
    }

    async function inspectFile(
      blob: Blob,
      fileName: string,
    ): Promise<Engine.FileVerification> {
      if (!blob.size)
        return { valid: false, type: "EMPTY", error: "Fayl boşdur." };
      if (!CONFIG.VERIFY_FILES) return { valid: null, type: "NOT_CHECKED" };

      if (blob.size > CONFIG.MAX_FILE_SIZE_BYTES) {
        return {
          valid: false,
          type: "TOO_LARGE",
          error: `Fayl ${CONFIG.MAX_FILE_SIZE_BYTES} bayt limitini keçir.`,
        };
      }

      const firstBytes = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
      const isZip = firstBytes[0] === 0x50 && firstBytes[1] === 0x4b;

      if (isZip) return inspectZip(blob, fileName);

      if (/\.(adoc|bdoc)$/i.test(fileName)) {
        return {
          valid: false,
          type: "BDOC",
          error: "ADOC/BDOC faylında ZIP imzası tapılmadı.",
        };
      }

      if (/\.pdf$/i.test(fileName)) {
        const header = await blob.slice(0, 5).text();
        return {
          valid: header === "%PDF-",
          type: "PDF",
          error: header === "%PDF-" ? null : "PDF imzası düzgün deyil.",
        };
      }

      return {
        valid: CONFIG.ALLOW_UNVERIFIED_BINARY_DOWNLOAD ? null : false,
        type: "BINARY",
        note: "Fayl boş deyil; format üzrə dərin yoxlama tətbiq edilməyib.",
      };
    }

    // ------------------------------------------------------------
    // 10. FILE NAMES AND DOWNLOAD
    // ------------------------------------------------------------

    function getDispositionFileName(header: string | null) {
      if (!header) return null;
      const extended = header.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
      if (extended) {
        try {
          return decodeURIComponent(extended[1]!.trim().replace(/^"|"$/g, ""));
        } catch {
          /* fall through */
        }
      }
      const normal = header.match(/filename\s*=\s*(?:"([^"]+)"|([^;]+))/i);
      return normal ? (normal[1] || normal[2])!.trim() : null;
    }

    function sanitizeFileName(value: unknown) {
      return (
        String(value || "document.bin")
          .replace(/[\\/:*?"<>|\u0000-\u001F]/g, "_")
          .replace(/^\.+/, "")
          .trim() || "document.bin"
      );
    }

    async function triggerDownload(blob: Blob, fileName: string) {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      link.style.display = "none";
      document.body.appendChild(link);

      try {
        link.click();
      } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), CONFIG.URL_REVOKE_DELAY_MS);
      }

      // The per-file fixed pause is applied after file processing in the task loop.
      await delay(0);
      return true;
    }

    // ------------------------------------------------------------
    // 11. ALL-TYPE TASK PROCESSING
    // ------------------------------------------------------------

    async function ensureAdminDocReviewContext(
      task: Engine.DiscoveredTask,
      forceRefresh = false,
    ): Promise<Engine.AdminDocReviewContext> {
      if (!forceRefresh && task.adminDocReviewContext?.taskNumber) {
        return task.adminDocReviewContext;
      }

      const taskId = encodeURIComponent(task.taskId);

      // The portal's task-management response supplies the taskNumber used
      // by the review API. Do not assume taskId === taskNumber for every row.
      const taskManagement = await apiJson<Engine.TaskManagementResponse>(
        "/api/task-management/public/v1/task/" + taskId,
        "AdminDocReview Task Management",
      );

      const taskData = taskManagement?.task;
      const taskNumber = taskData?.taskNumber;

      if (
        taskNumber === undefined ||
        taskNumber === null ||
        String(taskNumber) === ""
      ) {
        fail(
          "AdminDocReview Task Management cavabında task.taskNumber tapılmadı.",
        );
      }

      // This is the exact Actions route observed when the AdminDocReview
      // screen opens. reviewComplete is the portal's ADMIN_DOC_REVIEW_READ
      // action; sendForReaders is a different action and is never invoked.
      const actions = await apiJson<Engine.ReviewActions>(
        "/api/order/public/v1/tasks/adminDocReview/" +
          encodeURIComponent(taskNumber) +
          "/actions",
        "AdminDocReview Actions",
      );

      const lastAction = taskData!.lastAction || {};

      task.taskNumber = String(taskNumber);
      task.adminDocReviewContext = {
        taskNumber: String(taskNumber),
        taskIdMatchesTaskNumber: String(task.taskId) === String(taskNumber),
        taskStatus: taskData!.status ?? null,
        isNew: taskData!.isNew ?? null,
        isErroneous: taskData!.isErroneous ?? null,
        lastActionCode: lastAction.code ?? null,
        lastActionTs: lastAction.actionTs ?? null,
        actions: {
          sendForReaders: actions?.sendForReaders ?? null,
          reviewComplete: actions?.reviewComplete ?? null,
        },
      };

      return task.adminDocReviewContext;
    }

    function taskInfoPaths(task: Engine.DiscoveredTask) {
      const taskId = encodeURIComponent(task.taskId);
      const taskNumber = encodeURIComponent(task.taskNumber || task.taskId);

      // AdminDocReview's dedicated review-status query is the same
      // getReviewByTask query consumed by the portal's ORDER review flow.
      // The response exposes data.downloaded (not isRead/isNew).
      const routes: Record<string, string> = {
        AdminDocReview: "/api/order/public/v1/tasks/exec/review/" + taskNumber,
        ExamineDoc:
          "/api/karg/public/v1/incoming/tasks/exec/" + taskId + "/readTaskInfo",
        IntDocExamine: "/api/internal/public/v1/tasks/acquaintce/" + taskId,
        OutDocExamine: "/api/outgoing/public/v1/tasks/acquaintance/" + taskId,
      };

      const path = routes[task.taskType];
      return path ? [path] : [];
    }

    function attachmentPaths(task: Engine.DiscoveredTask) {
      const documentId = encodeURIComponent(task.documentId);

      // All four routes below were confirmed by successful HTTP 200
      // attachment-list requests observed in the user's AVIS browser.
      const routes: Record<string, string> = {
        AdminDocReview:
          "/api/order/public/v1/primary/" + documentId + "/attachmentFiles",
        ExamineDoc:
          "/api/karg/public/v1/incoming/documents/" +
          documentId +
          "/attachmentFiles",
        IntDocExamine:
          "/api/internal/public/v1/documents/" +
          documentId +
          "/attachmentFiles",
        OutDocExamine:
          "/api/outgoing/public/v1/documents/" +
          documentId +
          "/attachmentFiles",
      };

      const path = routes[task.taskType];
      if (!path) {
        throw new Error(
          "Naməlum taskType üçün qoşma API-si yoxdur: " + task.taskType,
        );
      }

      return [path];
    }

    async function apiJsonFromCandidates<T>(
      paths: string[],
      label: string,
      validator?: (data: T) => boolean,
    ): Promise<Engine.ApiCandidate<T>> {
      const failures = [];

      for (const path of paths) {
        const response = await apiGet(path);

        if (response.ok) {
          const contentType = response.headers.get("content-type") || "";
          if (
            !contentType.includes("application/json") &&
            !contentType.includes("+json")
          ) {
            failures.push(path + " — JSON deyil: " + contentType);
            continue;
          }

          const data: T = await response.json();
          if (!validator || validator(data)) {
            return { data, path, status: response.status };
          }

          failures.push(path + " — cavab formatı uyğun deyil");
          continue;
        }

        failures.push(path + " — HTTP " + response.status);
        if ([401, 403].includes(response.status)) break;
      }

      throw new Error(label + ": " + failures.join(" | "));
    }

    async function getTaskInfoAny(
      task: Engine.DiscoveredTask,
    ): Promise<Engine.ApiCandidate<Engine.TaskInfo>> {
      if (task.taskType === "AdminDocReview") {
        const context = await ensureAdminDocReviewContext(task);
        const result = await apiJsonFromCandidates<Engine.TaskInfo>(
          taskInfoPaths(task),
          "AdminDocReview Review Status",
          (data) =>
            data &&
            typeof data === "object" &&
            !Array.isArray(data) &&
            ("downloaded" in data || "isDownloaded" in data),
        );

        if (
          result.data.downloaded === undefined &&
          result.data.isDownloaded !== undefined
        ) {
          result.data = {
            ...result.data,
            downloaded: result.data.isDownloaded,
          };
        }

        result.data = {
          ...result.data,
          taskNumber: context.taskNumber,
          adminDocReviewContext: context,
        };

        return result;
      }

      const result = await apiJsonFromCandidates<Engine.TaskInfo>(
        taskInfoPaths(task),
        "Task Info",
        (data) =>
          data &&
          typeof data === "object" &&
          !Array.isArray(data) &&
          ("isRead" in data ||
            "downloaded" in data ||
            "isDownloaded" in data ||
            "task" in data),
      );

      // OutDocExamine returns isDownloaded, while the other confirmed
      // endpoints use downloaded. Normalize it for the shared processing
      // logic, retaining the original isDownloaded field in the report.
      if (
        result.data &&
        typeof result.data === "object" &&
        !Array.isArray(result.data) &&
        result.data.downloaded === undefined &&
        result.data.isDownloaded !== undefined
      ) {
        result.data = {
          ...result.data,
          downloaded: result.data.isDownloaded,
        };
      }

      return result;
    }

    async function getTaskInfoOptional(
      task: Engine.DiscoveredTask,
    ): Promise<Engine.OptionalTaskInfo> {
      // AdminDocReview needs Task Management first to resolve taskNumber,
      // then the dedicated ORDER review status endpoint.
      if (task.taskType === "AdminDocReview") {
        try {
          return await getTaskInfoAny(task);
        } catch (error) {
          warn(
            "AdminDocReview server status yoxlanmadı:",
            task.taskId,
            (error as Error).message,
          );
          return { data: null, path: null, error: (error as Error).message };
        }
      }

      const paths = taskInfoPaths(task);

      if (!paths.length) {
        return {
          data: null,
          path: null,
          error: "Bu taskType üçün oxunma statusu API-si hələ təsdiqlənməyib.",
        };
      }

      try {
        return await getTaskInfoAny(task);
      } catch (error) {
        warn("Task Info yoxlanmadı:", task.taskId, (error as Error).message);
        return { data: null, path: null, error: (error as Error).message };
      }
    }

    async function waitForServerDownloaded(
      task: Engine.DiscoveredTask,
    ): Promise<Engine.ServerConfirmation> {
      let last: Engine.OptionalTaskInfo = {
        data: null,
        path: null,
        error: null,
      };

      for (
        let attempt = 0;
        attempt < CONFIG.SERVER_STATUS_POLL_ATTEMPTS;
        attempt++
      ) {
        last = await getTaskInfoOptional(task);

        if (last.data?.downloaded === true) {
          return { confirmed: true, ...last, attempts: attempt + 1 };
        }

        if (attempt + 1 < CONFIG.SERVER_STATUS_POLL_ATTEMPTS) {
          await delay(CONFIG.SERVER_STATUS_POLL_INTERVAL_MS);
        }
      }

      return {
        confirmed: false,
        ...last,
        attempts: CONFIG.SERVER_STATUS_POLL_ATTEMPTS,
      };
    }

    async function waitForServerRead(
      task: Engine.DiscoveredTask,
    ): Promise<Engine.ServerConfirmation> {
      let last: Engine.OptionalTaskInfo = {
        data: null,
        path: null,
        error: null,
      };

      for (
        let attempt = 0;
        attempt < CONFIG.SERVER_STATUS_POLL_ATTEMPTS;
        attempt++
      ) {
        last = await getTaskInfoOptional(task);

        if (last.data?.isRead === true) {
          return { confirmed: true, ...last, attempts: attempt + 1 };
        }

        if (attempt + 1 < CONFIG.SERVER_STATUS_POLL_ATTEMPTS) {
          await delay(CONFIG.SERVER_STATUS_POLL_INTERVAL_MS);
        }
      }

      return {
        confirmed: false,
        ...last,
        attempts: CONFIG.SERVER_STATUS_POLL_ATTEMPTS,
      };
    }

    async function markAdminDocReviewMainAttachmentDownloaded(
      task: Engine.DiscoveredTask,
    ): Promise<Engine.DownloadMutation> {
      const context = await ensureAdminDocReviewContext(task);
      const path =
        "/api/order/public/v1/tasks/review/downloaded/" +
        encodeURIComponent(context.taskNumber);

      const response = await apiPut(
        path,
        undefined,
        "AdminDocReview main attachment downloaded təsdiqi",
      );

      return {
        method: "PUT",
        path,
        httpStatus: response.status,
      };
    }

    async function markAdminDocReviewRead(
      task: Engine.DiscoveredTask,
    ): Promise<Engine.ReadMutation> {
      const context = await ensureAdminDocReviewContext(task);

      if (context.actions?.reviewComplete !== true) {
        fail(
          "AdminDocReview Actions cavabında reviewComplete=true deyil; " +
            "oxunma əməliyyatı göndərilmədi.",
        );
      }

      const path =
        "/api/order/public/v1/tasks/review/complete/" +
        encodeURIComponent(context.taskNumber);

      // The portal's own ADMIN_DOC_REVIEW_READ handler sends
      // approvalRequestDto: { comment: "" }. This is not approval/signature.
      const response = await apiPut(
        path,
        { comment: "" },
        "AdminDocReview oxunmuş kimi qeyd etmə",
      );

      return {
        action: "ADMIN_DOC_REVIEW_READ",
        method: "PUT",
        path,
        httpStatus: response.status,
        accepted: true,
      };
    }

    async function markExamineDocRead(
      task: Engine.DiscoveredTask,
    ): Promise<Engine.ReadMutation> {
      if (task.taskType !== "ExamineDoc") {
        fail("KARG markAsRead yalnız ExamineDoc üçün nəzərdə tutulub.");
      }

      const path =
        "/api/karg/public/v1/incoming/tasks/exec/" +
        encodeURIComponent(task.taskId) +
        "/markAsRead";

      // The UI hook passes { taskId, approvalRequestDto: { comment } }.
      // The generated API endpoint sends approvalRequestDto itself as the body,
      // therefore the actual HTTP body is { comment: "" }.
      const response = await apiPost(
        path,
        { comment: "" },
        "ExamineDoc KARG markAsRead",
      );

      return {
        action: "EXAMINEDOC_MARK_AS_READ",
        method: "POST",
        path,
        httpStatus: response.status,
        accepted: true,
      };
    }

    async function getAttachmentsAny(task: Engine.DiscoveredTask) {
      const result = await apiJsonFromCandidates<
        Engine.Attachment[] | Engine.AttachmentResponse
      >(
        attachmentPaths(task),
        "Attachment Files",
        (data) =>
          Array.isArray(data) ||
          Array.isArray((data as Engine.AttachmentResponse)?.attachmentFiles),
      );

      // AdminDocReview returns the attachment array directly and uses
      // fileName/isConfidential; the other three types return
      // { attachmentFiles: [...] } and usually use name/confidential.
      const attachments = Array.isArray(result.data)
        ? result.data
        : result.data.attachmentFiles;

      const normalizedAttachments = attachments.map((file) => {
        const attachmentType = String(file?.attachmentType || "").toUpperCase();
        const adminDocReviewMain =
          task.taskType === "AdminDocReview" && attachmentType === "MAIN_SIGN";

        return {
          ...file,
          name: file?.name ?? file?.fileName ?? null,
          confidential: file?.confidential ?? file?.isConfidential ?? false,
          // AdminDocReview's observed primary attachment is MAIN_SIGN.
          // Keep the ordinary main=true flag for the other task types.
          main: file?.main === true || adminDocReviewMain,
        };
      });

      return {
        ...result,
        data: {
          attachmentFiles: normalizedAttachments,
        },
      };
    }

    async function preflightTask(
      task: Engine.DiscoveredTask,
    ): Promise<Engine.PreflightResult> {
      const info = await getTaskInfoOptional(task);

      if (info.data?.isRead === true) {
        return {
          task,
          eligible: false,
          reason: "Serverdə artıq oxunub.",
          before: info.data,
        };
      }

      return {
        task,
        eligible: true,
        before: info.data,
      };
    }

    async function processTask(
      preflight: Engine.PreflightResult,
    ): Promise<Engine.TaskResult> {
      const task = preflight.task;

      if (!SUPPORTED_TASK_TYPES.has(task.taskType)) {
        return {
          title: task.title,
          taskType: task.taskType,
          documentId: task.documentId,
          taskId: task.taskId,
          files: [],
          counts: {
            attachmentsReturned: 0,
            selectedAttachments: 0,
            downloadTriggered: 0,
            failed: 0,
            confidentialSkipped: 0,
            duplicateSkipped: 0,
            missingFileId: 0,
            unverified: 0,
          },
          status: "UNSUPPORTED_TASK_TYPE_SKIPPED",
          error: null,
        };
      }

      const taskResult: Engine.TaskResult = {
        title: task.title,
        taskType: task.taskType,
        documentId: task.documentId,
        taskId: task.taskId,
        taskNumber: task.taskNumber || null,
        before: preflight.before
          ? {
              downloaded: preflight.before.downloaded ?? null,
              isRead: preflight.before.isRead ?? null,
              taskNumber:
                preflight.before.taskNumber ?? task.taskNumber ?? null,
              adminDocReviewContext:
                preflight.before.adminDocReviewContext || null,
            }
          : null,
        downloadConfirmation: null,
        readConfirmation: null,
        after: null,
        files: [],
        counts: {
          attachmentsReturned: 0,
          selectedAttachments: 0,
          downloadTriggered: 0,
          failed: 0,
          confidentialSkipped: 0,
          duplicateSkipped: 0,
          missingFileId: 0,
          unverified: 0,
        },
        status: "PROCESSING",
        error: null,
      };

      log("----------------------------------------");
      log("Sənəd:", task.title);
      log("Task type:", task.taskType);
      log("Task ID:", task.taskId);

      try {
        const latestBefore = await getTaskInfoOptional(task);
        if (latestBefore.data?.isRead === true) {
          taskResult.status = "ALREADY_READ";
          return taskResult;
        }

        const attachmentResult = await getAttachmentsAny(task);
        const attachments = attachmentResult.data.attachmentFiles;
        taskResult.attachmentPath = attachmentResult.path;
        taskResult.counts.attachmentsReturned = attachments.length;

        const ordered = [...attachments].sort(
          (a, b) => Number(b?.main === true) - Number(a?.main === true),
        );
        const selected = CONFIG.DOWNLOAD_ALL_ATTACHMENTS
          ? ordered
          : ([ordered.find((x) => x?.main === true) || ordered[0]].filter(
              Boolean,
            ) as Engine.NormalizedAttachment[]);

        taskResult.counts.selectedAttachments = selected.length;

        const unique: Engine.DownloadableAttachment[] = [];
        const seenFileIds = new Set();
        let allFilesSucceeded = true;

        for (const file of selected) {
          const fileId = file?.fileId || file?.id || null;
          const fileName = safeText(file?.name || "document.bin", 250);

          if (!fileId) {
            taskResult.files.push({
              fileName,
              fileId: null,
              status: "MISSING_FILE_ID",
              error: "Qoşmada fileId/id yoxdur.",
            });
            taskResult.counts.missingFileId++;
            allFilesSucceeded = false;
            continue;
          }

          const normalizedId = String(fileId);
          if (seenFileIds.has(normalizedId)) {
            taskResult.files.push({
              fileName,
              fileId: normalizedId,
              status: "DUPLICATE_ATTACHMENT_SKIPPED",
            });
            taskResult.counts.duplicateSkipped++;
            continue;
          }
          seenFileIds.add(normalizedId);

          if (CONFIG.SKIP_CONFIDENTIAL && file.confidential === true) {
            taskResult.files.push({
              fileName,
              fileId: normalizedId,
              confidential: true,
              status: "CONFIDENTIAL_SKIPPED",
            });
            taskResult.counts.confidentialSkipped++;
            allFilesSucceeded = false;
            continue;
          }

          unique.push({ ...file, fileId: normalizedId, name: fileName });
        }

        for (const file of unique) {
          if (window.__AVIS_EXTENSION_STOP__ === true) {
            taskResult.status = "STOPPED_BY_USER";
            taskResult.error =
              "Dayandırma əmri alındı; növbəti fayl başladılmadı.";
            break;
          }

          try {
            const fileUrl = new URL(
              "/api/file-storage/public/v2/file",
              location.origin,
            );
            fileUrl.searchParams.set("fileId", file.fileId);

            log("Fayl endirilir:", file.name);

            const fileResponse = await apiGet(
              fileUrl.pathname + fileUrl.search,
              "*/*",
              { "X-Task-Id": task.taskId },
            );

            if (!fileResponse.ok)
              fail("File Storage HTTP " + fileResponse.status);

            const contentType = fileResponse.headers.get("content-type") || "";
            if (/application\/json|\+json|text\/html/i.test(contentType)) {
              fail("Fayl əvəzinə JSON/HTML cavabı alındı: " + contentType);
            }

            const blob = await fileResponse.blob();
            if (!blob.size) fail("Fayl boşdur.");
            if (blob.size > CONFIG.MAX_FILE_SIZE_BYTES) {
              fail("Fayl ölçüsü maksimum limitdən böyükdür.");
            }

            const dispositionName = getDispositionFileName(
              fileResponse.headers.get("content-disposition"),
            );
            const fileName = sanitizeFileName(
              file.name || dispositionName || file.fileId,
            );

            const verification = await inspectFile(blob, fileName);

            if (verification.valid === false) {
              fail(
                "Fayl yoxlamadan keçmədi: " +
                  (verification.error ||
                    verification.signature?.error ||
                    verification.type ||
                    "INVALID"),
              );
            }

            if (
              verification.type === "BDOC" &&
              CONFIG.REQUIRE_BDOC_SIGNATURE_VERIFICATION &&
              verification.cryptoSignatureVerified !== true
            ) {
              fail("BDOC imzası tam təsdiqlənmədi.");
            }

            if (verification.valid === null) taskResult.counts.unverified++;

            await triggerDownload(blob, fileName);

            const sha256 = bytesToHex(
              await digestBytes(
                new Uint8Array(await blob.arrayBuffer()),
                "SHA-256",
              ),
            );

            taskResult.files.push({
              fileName,
              fileId: file.fileId,
              main: file.main === true,
              attachmentType: file.attachmentType ?? null,
              origin: file.origin ?? null,
              serverFileHash: file.fileHash ?? null,
              serverFileHashLength:
                file.fileHash == null ? null : String(file.fileHash).length,
              fileHashAlgorithmStatus: "NOT_DETERMINED",
              isConfidential: file.isConfidential ?? null,
              confidential: file.confidential === true,
              asanImzaSign: file.asanImzaSign ?? null,
              pageCount: file.pageCount ?? file.pagesCount ?? null,
              contentType,
              size: blob.size,
              verification,
              sha256,
              status: "DOWNLOAD_TRIGGERED",
            });

            taskResult.counts.downloadTriggered++;
            log("FAYL UĞURLU:", fileName, blob.size, "byte");
          } catch (fileError) {
            taskResult.files.push({
              fileName: file.name,
              fileId: file.fileId,
              main: file.main === true,
              attachmentType: file.attachmentType ?? null,
              origin: file.origin ?? null,
              serverFileHash: file.fileHash ?? null,
              isConfidential: file.isConfidential ?? null,
              confidential: file.confidential === true,
              asanImzaSign: file.asanImzaSign ?? null,
              status: "FILE_ERROR",
              error: (fileError as Error).message,
            });
            taskResult.counts.failed++;
            allFilesSucceeded = false;
            warn("FAYL XƏTASI:", file.name, (fileError as Error).message);
          }

          await delay(CONFIG.DOWNLOAD_DELAY_MS);
        }

        if (window.__AVIS_EXTENSION_STOP__ === true) {
          taskResult.status = "STOPPED_BY_USER";
          taskResult.error =
            "İstifadəçi emalı dayandırdı; oxunma əməliyyatı göndərilmədi.";
          return taskResult;
        }

        const incomplete =
          taskResult.counts.failed +
          taskResult.counts.missingFileId +
          taskResult.counts.confidentialSkipped;

        if (!allFilesSucceeded || incomplete > 0) {
          taskResult.status = "DOWNLOAD_INCOMPLETE";
          taskResult.error = "Bütün qoşmalar uğurla endirilmədi.";
          return taskResult;
        }

        if (task.taskType === "AdminDocReview") {
          // Only MAIN_SIGN is accepted as the AdminDocReview primary file.
          // Do not notify the server or mark read if it was not downloaded.
          const mainFileSucceeded = taskResult.files.some(
            (file) =>
              file.main === true && file.status === "DOWNLOAD_TRIGGERED",
          );

          if (!mainFileSucceeded) {
            taskResult.status = "MAIN_ATTACHMENT_NOT_CONFIRMED";
            taskResult.error =
              "AdminDocReview üçün MAIN_SIGN əsas qoşması uğurla endirilmədi və ya müəyyən edilmədi.";
            return taskResult;
          }

          const statusBeforeConfirmation = await getTaskInfoOptional(task);
          let mutationResult = null;

          if (statusBeforeConfirmation.data?.downloaded !== true) {
            mutationResult =
              await markAdminDocReviewMainAttachmentDownloaded(task);
          }

          const serverConfirmation = await waitForServerDownloaded(task);

          taskResult.downloadConfirmation = {
            statusEndpoint:
              serverConfirmation.path ||
              (task.taskNumber
                ? "/api/order/public/v1/tasks/exec/review/" +
                  encodeURIComponent(task.taskNumber)
                : null),
            mutationSent: Boolean(mutationResult),
            mutationEndpoint: mutationResult?.path || null,
            mutationHttpStatus: mutationResult?.httpStatus ?? null,
            alreadyDownloadedBeforeConfirmation:
              statusBeforeConfirmation.data?.downloaded === true,
            confirmed: serverConfirmation.confirmed,
            downloaded: serverConfirmation.data?.downloaded ?? null,
            attempts: serverConfirmation.attempts ?? 0,
            error: serverConfirmation.error || null,
          };

          if (!serverConfirmation.confirmed) {
            taskResult.status = "SERVER_DOWNLOAD_UNCONFIRMED";
            taskResult.error =
              "Əsas fayl endirildi, lakin server downloaded=true təsdiq etmədi. " +
              "Oxunma əməliyyatı göndərilmədi.";
            return taskResult;
          }

          if (CONFIG.MARK_ADMIN_DOC_REVIEW_AS_READ) {
            const readConfirmation = await markAdminDocReviewRead(task);
            taskResult.readConfirmation = readConfirmation;

            // Refresh metadata after the read action for an auditable result.
            try {
              const updatedContext = await ensureAdminDocReviewContext(
                task,
                true,
              );
              taskResult.after = {
                taskStatus: updatedContext.taskStatus,
                isNew: updatedContext.isNew,
                lastActionCode: updatedContext.lastActionCode,
                lastActionTs: updatedContext.lastActionTs,
                reviewCompleteAvailable:
                  updatedContext.actions?.reviewComplete ?? null,
              };
            } catch (refreshError) {
              taskResult.after = {
                verification: "NOT_RECHECKED",
                error: (refreshError as Error).message,
              };
            }

            taskResult.status = "READ_MARKED";
          } else {
            taskResult.status = "DOWNLOAD_COMPLETE";
          }
        } else if (task.taskType === "ExamineDoc") {
          // Do not send markAsRead unless the KARG status endpoint confirms
          // the downloaded flag after the selected attachments were fetched.
          const statusBeforeRead = await getTaskInfoOptional(task);

          if (statusBeforeRead.data?.isRead === true) {
            taskResult.after = {
              downloaded: statusBeforeRead.data.downloaded ?? null,
              isRead: true,
              taskStatus: statusBeforeRead.data.task?.status ?? null,
            };
            taskResult.status = "ALREADY_READ";
            return taskResult;
          }

          const serverDownload = await waitForServerDownloaded(task);
          taskResult.downloadConfirmation = {
            statusEndpoint:
              serverDownload.path || taskInfoPaths(task)[0] || null,
            confirmed: serverDownload.confirmed,
            downloaded: serverDownload.data?.downloaded ?? null,
            attempts: serverDownload.attempts ?? 0,
            error: serverDownload.error || null,
          };

          if (!serverDownload.confirmed) {
            taskResult.status = "SERVER_DOWNLOAD_UNCONFIRMED";
            taskResult.error =
              "Qoşmalar endirildi, lakin KARG readTaskInfo downloaded=true təsdiq etmədi. " +
              "markAsRead göndərilmədi.";
            return taskResult;
          }

          if (CONFIG.MARK_EXAMINE_DOC_AS_READ) {
            const readStatusBeforeMutation = await getTaskInfoOptional(task);

            if (readStatusBeforeMutation.data?.isRead === true) {
              taskResult.after = {
                downloaded: readStatusBeforeMutation.data.downloaded ?? null,
                isRead: true,
                taskStatus: readStatusBeforeMutation.data.task?.status ?? null,
              };
              taskResult.status = "ALREADY_READ";
              return taskResult;
            }

            const mutation = await markExamineDocRead(task);
            const serverRead = await waitForServerRead(task);

            taskResult.readConfirmation = {
              ...mutation,
              confirmed: serverRead.confirmed,
              isRead: serverRead.data?.isRead ?? null,
              attempts: serverRead.attempts ?? 0,
              statusEndpoint: serverRead.path || taskInfoPaths(task)[0] || null,
              error: serverRead.error || null,
            };

            taskResult.after = {
              downloaded: serverRead.data?.downloaded ?? null,
              isRead: serverRead.data?.isRead ?? null,
              taskStatus: serverRead.data?.task?.status ?? null,
              taskType: serverRead.data?.task?.type ?? null,
            };

            if (!serverRead.confirmed) {
              taskResult.status = "SERVER_READ_UNCONFIRMED";
              taskResult.error =
                "KARG markAsRead POST-u qəbul edildi, lakin readTaskInfo isRead=true təsdiq etmədi.";
              return taskResult;
            }

            taskResult.status = "READ_MARKED";
          } else {
            taskResult.status = "DOWNLOAD_COMPLETE";
          }
        } else {
          taskResult.status = "DOWNLOAD_COMPLETE";
        }
      } catch (error) {
        taskResult.status = "TASK_ERROR";
        taskResult.error = (error as Error).message;
        console.error(TAG, "TASK ERROR:", error);
      }

      return taskResult;
    }

    // ------------------------------------------------------------
    // 12. MAIN EXECUTION — STRICTLY SEQUENTIAL ATTACHMENT DOWNLOADS
    // ------------------------------------------------------------

    log("AVIS V11 BAŞLADI");
    log("Tənzimləmələr:", CONFIG);
    log("SAFETY POLICY:", SAFETY_POLICY);
    log(
      "AdminDocReview: Task Management → /tasks/exec/review/{taskNumber} → downloaded=true.",
    );
    log(
      "AdminDocReview: MAIN_SIGN -> downloaded=true -> reviewComplete ilə oxunma təsdiqi.",
    );
    log(
      "ExamineDoc: bütün qoşmalar -> readTaskInfo.downloaded=true -> POST markAsRead -> isRead=true təsdiqi.",
    );
    log(
      "ExamineDoc sendToRead/sendForExamine yönləndirməsi heç vaxt çağırılmır.",
    );
    log("isNew və MainDocExaminedByUser oxunma statusu kimi istifadə edilmir.");
    log(
      "Ardıcıllıq: bir tapşırıq → bütün qoşmaların endirilməsi və yoxlanması → növbəti tapşırıq.",
    );
    log("Uyğun bildirişdə xəta olarsa, sonrakı bildirişə keçid dayandırılır.");

    const preflightResults: Engine.PreflightResult[] = [];
    let haltedOnTask: Engine.HaltedTask | null = null;

    for (const task of tasks) {
      if ((window.__AVIS_EXTENSION_STOP__ as boolean | undefined) === true) {
        haltedOnTask = {
          title: task.title,
          taskType: task.taskType,
          taskId: task.taskId,
          status: "STOPPED_BY_USER",
          error: "İstifadəçi növbəti tapşırıqdan əvvəl emalı dayandırdı.",
        };
        break;
      }
      if (processedTasks.has(task.taskId)) continue;
      processedTasks.add(task.taskId);

      let check: Engine.PreflightResult;
      try {
        check = await preflightTask(task);
      } catch (error) {
        check = {
          task,
          eligible: false,
          reason: "Bildiriş yoxlanarkən xəta: " + (error as Error).message,
          before: null,
        };
      }

      preflightResults.push(check);

      log(
        "YOXLAMA:",
        task.taskType,
        task.taskId,
        check.eligible ? "ENDİRİLMƏ ÜÇÜN NAMİZƏDDİR" : "SKIP: " + check.reason,
      );

      if ((window.__AVIS_EXTENSION_STOP__ as boolean | undefined) === true) {
        haltedOnTask = {
          title: task.title,
          taskType: task.taskType,
          taskId: task.taskId,
          status: "STOPPED_BY_USER",
          error: "İstifadəçi emalı dayandırdı.",
        };
        break;
      }

      if (!check.eligible) {
        await delay(CONFIG.TASK_DELAY_MS);
        continue;
      }

      // Critical sequencing rule: do not preflight future rows. Finish this
      // task's attachment processing before touching the next task
      // in the original table order.
      const result = await processTask(check);
      taskResults.push(result);

      log("BİLDİRİŞ NƏTİCƏSİ:", task.title, result.status);

      if (
        !["DOWNLOAD_COMPLETE", "READ_MARKED", "ALREADY_READ"].includes(
          result.status,
        )
      ) {
        haltedOnTask = {
          title: task.title,
          taskType: task.taskType,
          taskId: task.taskId,
          status: result.status,
          error: result.error || null,
        };
        warn(
          "ARDICILLIQ DAYANDIRILDI. Bu tapşırığın qoşmaları tam endirilmədiyi üçün növbəti tapşırığa keçilmir.",
          haltedOnTask,
        );
        break;
      }

      await delay(CONFIG.TASK_DELAY_MS);
    }

    const eligibleCount = preflightResults.filter((x) => x.eligible).length;
    const skippedPreflights = preflightResults.filter((x) => !x.eligible);

    window.__AVIS_V4_PREFLIGHT__ = {
      scanned: preflightResults.length,
      eligible: eligibleCount,
      skipped: skippedPreflights.length,
      sequential: true,
      haltedOnTask,
      results: preflightResults.map((x) => ({
        title: x.task.title,
        taskType: x.task.taskType,
        taskId: x.task.taskId,
        eligible: x.eligible,
        reason: x.reason || null,
      })),
    };

    console.table(window.__AVIS_V4_PREFLIGHT__.results);

    if (eligibleCount === 0) {
      log("Endirilmə üçün yeni tapşırıq tapılmadı.");
    }

    // ------------------------------------------------------------
    // 13. FINAL REPORT
    // ------------------------------------------------------------

    const allFiles = taskResults.flatMap((task) =>
      task.files.map((file) => ({
        title: task.title,
        taskId: task.taskId,
        ...file,
      })),
    );

    const summary = {
      processedTasks: taskResults.length,
      filesDownloadedTriggered: allFiles.filter(
        (x) => x.status === "DOWNLOAD_TRIGGERED",
      ).length,
      fileErrors: allFiles.filter((x) => x.status === "FILE_ERROR").length,
      missingFileId: allFiles.filter((x) => x.status === "MISSING_FILE_ID")
        .length,
      confidentialSkipped: allFiles.filter(
        (x) => x.status === "CONFIDENTIAL_SKIPPED",
      ).length,
      duplicateSkipped: allFiles.filter(
        (x) => x.status === "DUPLICATE_ATTACHMENT_SKIPPED",
      ).length,
      skippedAlreadyRead: skippedPreflights.length,
      skippedUnknownTaskCount: unsupportedTasks.length,
      unknownTaskTypes: unknownTypeSummary,
      supportedTaskTypes: [...SUPPORTED_TASK_TYPES],
      downloadIncomplete: taskResults.filter(
        (x) => x.status === "DOWNLOAD_INCOMPLETE",
      ).length,
      readMarkedTotal: taskResults.filter((x) => x.status === "READ_MARKED")
        .length,
      adminDocReviewReadMarked: taskResults.filter(
        (x) => x.taskType === "AdminDocReview" && x.status === "READ_MARKED",
      ).length,
      examineDocReadMarked: taskResults.filter(
        (x) => x.taskType === "ExamineDoc" && x.status === "READ_MARKED",
      ).length,
      examineDocServerDownloadUnconfirmed: taskResults.filter(
        (x) =>
          x.taskType === "ExamineDoc" &&
          x.status === "SERVER_DOWNLOAD_UNCONFIRMED",
      ).length,
      examineDocServerReadUnconfirmed: taskResults.filter(
        (x) =>
          x.taskType === "ExamineDoc" && x.status === "SERVER_READ_UNCONFIRMED",
      ).length,
      adminDocReviewServerDownloadConfirmed: taskResults.filter(
        (x) =>
          x.taskType === "AdminDocReview" &&
          x.downloadConfirmation?.confirmed === true,
      ).length,
      adminDocReviewServerDownloadUnconfirmed: taskResults.filter(
        (x) =>
          x.taskType === "AdminDocReview" &&
          x.status === "SERVER_DOWNLOAD_UNCONFIRMED",
      ).length,
      adminDocReviewMainAttachmentNotConfirmed: taskResults.filter(
        (x) =>
          x.taskType === "AdminDocReview" &&
          x.status === "MAIN_ATTACHMENT_NOT_CONFIRMED",
      ).length,
      adminDocReviewReadActionUnavailable: taskResults.filter(
        (x) =>
          x.taskType === "AdminDocReview" &&
          x.status === "TASK_ERROR" &&
          /reviewComplete=true/.test(x.error || ""),
      ).length,
      serverDownloadedTrueBeforeRun: preflightResults.filter(
        (x) => x.before?.downloaded === true,
      ).length,
      serverDownloadedFalseBeforeRun: preflightResults.filter(
        (x) => x.before?.downloaded === false,
      ).length,
      serverDownloadedStatusUnknownBeforeRun: preflightResults.filter(
        (x) => x.before?.downloaded !== true && x.before?.downloaded !== false,
      ).length,
      haltedOnTask: haltedOnTask,
      sequentialProcessing: true,
    };

    const run = {
      version: "AVIS V11 — EXAMINEDOC MARK-AS-READ + ADMIN DOC REVIEW READ",
      startedAt,
      completedAt: new Date().toISOString(),
      config: { ...CONFIG },
      safety: {
        networkMethodsUsedByScript: ["GET", "POST", "PUT"],
        postEndpointsUsedOnlyForExamineDocRead: [
          "/api/karg/public/v1/incoming/tasks/exec/{taskId}/markAsRead",
        ],
        putEndpointsUsedOnlyForAdminDocReview: [
          "/api/order/public/v1/tasks/review/downloaded/{taskNumber}",
          "/api/order/public/v1/tasks/review/complete/{taskNumber}",
        ],
        strictSequentialProcessing: true,
        waitForServerDownloadedTrue: true,
        adminDocReviewReadActionEnabled: CONFIG.MARK_ADMIN_DOC_REVIEW_AS_READ,
        examineDocReadActionEnabled: CONFIG.MARK_EXAMINE_DOC_AS_READ,
        examineDocReadRequiresServerDownloadedTrue: true,
        examineDocReadRequiresServerIsReadTrueAfterMutation: true,
        sendToReadOrSendForExamineInvoked: false,
        policyMode: SAFETY_POLICY.MODE,
        taskTypeAllowList: [...SUPPORTED_TASK_TYPES],
        unknownTaskTypesSkipped: unknownTypeSummary,
        stopQueueOnEligibleTaskFailure: true,
        attachmentDownloadsEnabled: true,
        taskExecutionEnabled: false,
        approvalWorkflowEnabled: false,
        signatureWorkflowEnabled: false,
        otherWorkflowActionsInvoked: false,
      },
      summary,
      unknownTaskTypesSkipped: unknownTypeSummary,
      results: taskResults,
    };

    window.documentDownloadResults = taskResults;
    window.__KARG_V3_RUN__ = run; // Backward-compatible alias
    window.__AVIS_V6_RUN__ = run; // Backward-compatible alias
    window.__AVIS_V8_RUN__ = run;
    window.__AVIS_V10_RUN__ = run; // Backward-compatible alias
    window.__AVIS_V11_RUN__ = run;
    window.__AVIS_V9_RUN__ = run;
    window.__AVIS_V7_RUN__ = run; // Backward-compatible alias

    console.log("");
    console.log("==========================================");
    console.log("AVIS V11 — EMAL TAMAMLANDI");
    console.log("==========================================");

    console.table(
      taskResults.map((task) => ({
        title: task.title,
        documentId: task.documentId,
        taskId: task.taskId,
        beforeDownloaded: task.before?.downloaded,
        beforeIsRead: task.before?.isRead,
        downloaded: task.counts.downloadTriggered,
        failed: task.counts.failed,
        confidentialSkipped: task.counts.confidentialSkipped,
        missingFileId: task.counts.missingFileId,
        status: task.status,
        downloadConfirmation: task.downloadConfirmation || null,
        readConfirmation: task.readConfirmation || null,
        after: task.after || null,
        error: task.error || null,
      })),
    );

    console.log("========== FILE RESULTS ==========");
    console.table(
      allFiles.map((file) => ({
        title: file.title,
        fileName: file.fileName,
        fileId: file.fileId,
        size: file.size,
        format: file.verification?.type || null,
        integrity: file.verification?.valid ?? null,
        rsaSignature:
          file.verification?.signature?.rsaSignatureVerified ?? null,
        certKeyMatch:
          file.verification?.signature
            ?.certificatePublicKeyMatchesRSAKeyValue ?? null,
        status: file.status,
        error: file.error || null,
      })),
    );

    console.log("========== SUMMARY ==========");
    console.table([summary]);
    log(
      "Tam hesabat: window.__AVIS_V11_RUN__ (həmçinin köhnə alias-lar saxlanılıb).",
    );
    log("Task nəticələri: window.documentDownloadResults");
    log("AVIS V11 işi bitirdi.");

    window.__AVIS_EXTENSION_STATE__ = {
      running: false,
      startedAt,
      completedAt: new Date().toISOString(),
      summary,
    };
    window.__AVIS_EXTENSION_RUNNING__ = false;
    window.__AVIS_EXTENSION_STOP__ = false;
  })().catch((error) => {
    window.__AVIS_EXTENSION_RUNNING__ = false;
    window.__AVIS_EXTENSION_STATE__ = {
      running: false,
      failedAt: new Date().toISOString(),
      error: String((error as Error)?.message || error),
    };
    console.error("[AVIS EXTENSION] Emal xətası:", error);
  });
});
