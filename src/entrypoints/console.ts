import type * as Engine from "@/features/task-processing/engine-types";

export default defineUnlistedScript(() => {
  // Installation is inert. The controller invokes this in one checked MAIN
  // operation with the selected settings and the probed document identity.
  window.__AVIS_EXTENSION_LAUNCH__ = (options) => {
    if (window.__AVIS_EXTENSION_RUNNING__ === true) {
      return Promise.resolve<Engine.EngineLaunchResult>({
        started: false,
        error: "Bu tabda emal artıq davam edir.",
      });
    }
    window.__AVIS_EXTENSION_CONFIG__ = options;
    window.__AVIS_EXTENSION_RUN__ = crypto.randomUUID();
    let acknowledge!: (result: Engine.EngineLaunchResult) => void;
    const launched = new Promise<Engine.EngineLaunchResult>((resolve) => {
      acknowledge = resolve;
    });
    let detachSessionObserver = () => {};
    window.__AVIS_EXTENSION_COMPLETION__ = (async () => {
      "use strict";

      window.__AVIS_EXTENSION_RUNNING__ = true;
      window.__AVIS_EXTENSION_STOP__ = false;
      window.__AVIS_EXTENSION_STATE__ = {
        running: true,
        startedAt: new Date().toISOString(),
      };
      if (
        location.origin !== "https://avis2.taxes.gov.az" ||
        !(
          location.pathname === "/member/tasks" ||
          location.pathname.startsWith("/member/tasks/")
        )
      ) {
        throw new Error("AVIS portalında /member/tasks səhifəsini açın.");
      }

      const extensionOptions =
        options && typeof options === "object" ? options : null;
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
      // IntDocExamine / OutDocExamine use their own captured frontend contracts:
      //   downloaded -> current read/examine action -> POST markAsRead
      //   -> verify isRead=true on the corresponding status resource.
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

        // Confidential files are skipped; an incomplete task is never marked read.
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
        MARK_INT_DOC_EXAMINE_AS_READ: true,
        MARK_OUT_DOC_EXAMINE_AS_READ: true,

        REQUEST_RETRIES: 1,
        SERVER_STATUS_POLL_ATTEMPTS: 8,
        SERVER_STATUS_POLL_INTERVAL_MS: 650,
        // Read mutations can finish asynchronously after the old ~5 s window.
        // Keep the current notice until confirmation or a bounded task error.
        SERVER_READ_POLL_ATTEMPTS: 46,
        SERVER_READ_TIMEOUT_MS: 30_000,

        // Fixed pacing interval selected by the user; no timing randomization is used.
        DOWNLOAD_DELAY_MS: extensionIntervalMs ?? 1200,
        TASK_DELAY_MS: extensionIntervalMs ?? 800,
        URL_REVOKE_DELAY_MS: 60000,
        REQUEST_TIMEOUT_MS: 15_000,
        BODY_TIMEOUT_MS: 60_000,
        // Portal status/detail and attachment-list responses can exceed 2 MiB.
        // Keep a separate bounded metadata budget; archive/XML limits stay strict.
        MAX_JSON_SIZE_BYTES: 32 * 1024 * 1024,
        MAX_ZIP_ENTRIES: 10_000,
        MAX_SIGNATURE_XML_BYTES: 2 * 1024 * 1024,
        MAX_XML_ELEMENTS: 20_000,
        MAX_XML_DEPTH: 64,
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

      // ------------------------------------------------------------
      // 1. SESSION TOKEN
      // ------------------------------------------------------------

      let boundSession: string | undefined;
      let checkedToken: string | undefined;
      let sessionError: Error | undefined;
      const initialStorageSession = localStorage.getItem("session-id");

      function sessionChanged(message: string): Error {
        sessionError ??= new Error(message);
        sessionError.name = "AvisSessionChangedError";
        return sessionError;
      }

      function extractSessionToken(value: string | null): string | undefined {
        return value?.match(
          /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/,
        )?.[0];
      }

      function sessionIdentity(token: string): string {
        try {
          const payload = token.split(".")[1]!;
          const decoded: unknown = JSON.parse(
            atob(payload.replace(/-/g, "+").replace(/_/g, "/")),
          );
          if (
            decoded &&
            typeof decoded === "object" &&
            !Array.isArray(decoded)
          ) {
            const claims = decoded as Record<string, unknown>;
            // Captured JWTs identify both the employee and login session.
            // exp/iat and the signature may change during a normal refresh.
            if (
              typeof claims.sub === "string" &&
              claims.sub &&
              typeof claims.sessionId === "string" &&
              claims.sessionId
            )
              return JSON.stringify([
                claims.iss,
                claims.sub,
                claims.fin,
                claims.sessionId,
              ]);
          }
        } catch {
          // Unrecognized tokens can only continue while their bytes stay equal.
        }
        return token;
      }

      function sessionToken(): string {
        if (sessionError) throw sessionError;
        // S02272 Storage binds refreshes to session-id as well as the JWT.
        // Older portal states without that key still use JWT continuity.
        if (
          initialStorageSession !== null &&
          localStorage.getItem("session-id") !== initialStorageSession
        )
          throw sessionChanged(
            "AVİS istifadəçisi və ya sessiyası dəyişdi; emalı yenidən başladın.",
          );
        const token = extractSessionToken(localStorage.getItem("aztax-jwt"));
        if (!token) {
          const message = "JWT tapılmadı. AVİS portalına yenidən daxil olun.";
          throw boundSession === undefined
            ? new Error(message)
            : sessionChanged(message);
        }
        if (token !== checkedToken) {
          const identity = sessionIdentity(token);
          if (boundSession !== undefined && identity !== boundSession) {
            throw sessionChanged(
              "AVİS istifadəçisi və ya sessiyası dəyişdi; emalı yenidən başladın.",
            );
          }
          boundSession = identity;
          checkedToken = token;
        }
        return token;
      }
      sessionToken();

      const observeSession = (event: StorageEvent) => {
        if (event.storageArea !== localStorage) return;
        // Another tab can change the login and restore it before our next
        // request. Use the event's value and permanently invalidate this run.
        const incoming = extractSessionToken(event.newValue);
        if (
          event.key === null ||
          (event.key === "aztax-jwt" &&
            (!incoming || sessionIdentity(incoming) !== boundSession)) ||
          (event.key === "session-id" &&
            initialStorageSession !== null &&
            event.newValue !== initialStorageSession)
        )
          sessionChanged(
            "AVİS istifadəçisi və ya sessiyası dəyişdi; emalı yenidən başladın.",
          );
      };
      window.addEventListener("storage", observeSession);
      detachSessionObserver = () =>
        window.removeEventListener("storage", observeSession);

      // ------------------------------------------------------------
      // 2. REQUEST IDS
      // ------------------------------------------------------------

      // S02270 refreshToken.ts uses a random decimal prefix * 10^7 and a
      // BigInt counter. Own the counter so portal bundle/module renumbering
      // cannot break processing or require executing its Webpack modules.
      const requestSeed = crypto.getRandomValues(new Uint32Array(2));
      let requestCounter =
        (((BigInt(requestSeed[0]!) << 32n) | BigInt(requestSeed[1]!)) %
          10_000_000_000_000_000n) *
        10_000_000n;

      function makeRequestId() {
        const id = String(++requestCounter);
        // S02268 uses Storage.setItem, and S00017 Logger reads JSON through
        // Storage.getItem. Keep large decimal IDs as strings without rounding.
        localStorage.setItem("X-Request-Id", JSON.stringify(id));
        return id;
      }

      // ------------------------------------------------------------
      // 3. API HELPERS — GET plus narrowly scoped read mutations
      // ------------------------------------------------------------

      function throwIfStopped() {
        if (window.__AVIS_EXTENSION_STOP__ === true) {
          const error = new Error(
            "İstifadəçi emalı dayandırdı; yeni əməliyyat göndərilmədi.",
          );
          error.name = "AvisStopError";
          throw error;
        }
      }

      async function timed<T>(
        operation: Promise<T>,
        ms: number,
        label: string,
        cancel: () => void,
      ): Promise<T> {
        let timer: ReturnType<typeof setTimeout> | undefined;
        let interruptionTimer: ReturnType<typeof setInterval> | undefined;
        const interrupted = new Promise<never>((_resolve, reject) => {
          interruptionTimer = setInterval(() => {
            try {
              throwIfStopped();
              sessionToken();
            } catch (error) {
              reject(error);
              cancel();
            }
          }, 100);
        });
        const timeout = new Promise<never>((_resolve, reject) => {
          timer = setTimeout(function avisTimeout() {
            reject(new Error(label + ": vaxt limiti bitdi."));
            cancel();
          }, ms);
        });
        try {
          return await Promise.race([operation, timeout, interrupted]);
        } finally {
          clearTimeout(timer);
          clearInterval(interruptionTimer);
        }
      }

      async function boundedFetch(
        path: string | URL,
        options: RequestInit,
      ): Promise<Response> {
        throwIfStopped();
        const controller = new AbortController();
        const response = await timed(
          fetch(new URL(path, location.origin), {
            ...options,
            cache: "no-store",
            redirect: "error",
            signal: controller.signal,
          }),
          CONFIG.REQUEST_TIMEOUT_MS,
          "HTTP sorğusu",
          () => controller.abort(),
        );
        try {
          sessionToken();
          if (response.status === 401)
            throw sessionChanged(
              "AVİS sessiyası təsdiqlənmədi (HTTP 401); portala yenidən daxil olun.",
            );
          // Error statuses can wrap an expired login, even behind a proxy's
          // 5xx. Detect explicit authentication loss before any GET retry.
          // These bodies are never used as successful documents or controls.
          if (!response.ok) await inspectUnexpectedPortalBody(response);
        } catch (error) {
          void response.body?.cancel().catch(() => {});
          throw error;
        }
        return response;
      }

      async function readLimitedStream(
        stream: ReadableStream<Uint8Array>,
        limit: number,
        label: string,
      ): Promise<Engine.ByteArray> {
        const reader = stream.getReader();
        const parts: Engine.ByteArray[] = [];
        const deadline = Date.now() + CONFIG.BODY_TIMEOUT_MS;
        let size = 0;
        const checkDeadline = () => {
          if (Date.now() >= deadline) {
            void reader.cancel().catch(() => {});
            fail(label + ": vaxt limiti bitdi.");
          }
        };
        try {
          while (true) {
            throwIfStopped();
            sessionToken();
            checkDeadline();
            const remaining = deadline - Date.now();
            const next = await timed(reader.read(), remaining, label, () => {
              void reader.cancel().catch(() => {});
            });
            throwIfStopped();
            sessionToken();
            checkDeadline();
            if (next.done) break;
            size += next.value.byteLength;
            if (size > limit) {
              void reader.cancel().catch(() => {});
              fail(
                label +
                  ": ölçü maksimum limitdən böyükdür (limit " +
                  limit / (1024 * 1024) +
                  " MiB).",
              );
            }
            parts.push(Uint8Array.from(next.value));
          }
        } finally {
          reader.releaseLock();
        }
        const bytes = new Uint8Array(size);
        let offset = 0;
        for (const part of parts) {
          checkDeadline();
          bytes.set(part, offset);
          offset += part.length;
        }
        checkDeadline();
        return bytes;
      }

      async function readResponse(
        response: Response,
        limit: number,
        label = "HTTP cavabı",
      ): Promise<Engine.ByteArray> {
        const declaredLength = response.headers.get("content-length");
        const length = declaredLength === null ? null : Number(declaredLength);
        if (
          declaredLength !== null &&
          (!/^\d+$/.test(declaredLength.trim()) ||
            !Number.isSafeInteger(length))
        ) {
          void response.body?.cancel().catch(() => {});
          fail(label + ": Content-Length düzgün deyil.");
        }
        const encoding = response.headers
          .get("content-encoding")
          ?.trim()
          .toLowerCase();
        // Fetch returns decoded bytes; a compressed length describes the wire
        // representation. Apply the body budget to the decoded stream itself.
        const comparableLength = !encoding || encoding === "identity";
        if (comparableLength && length !== null && length > limit) {
          void response.body?.cancel().catch(() => {});
          fail(
            label +
              ": ölçü maksimum limitdən böyükdür (limit " +
              limit / (1024 * 1024) +
              " MiB).",
          );
        }
        const bytes = response.body
          ? await readLimitedStream(response.body, limit, label)
          : new Uint8Array();
        if (comparableLength && length !== null && length !== bytes.byteLength)
          fail(
            label +
              ": Content-Length faktiki cavab ölçüsü ilə uyğun gəlmir; natamam cavab qəbul edilmədi.",
          );
        sessionToken();
        return bytes;
      }

      async function responseText(
        response: Response,
        label: string,
      ): Promise<string> {
        const bytes = await readResponse(
          response,
          CONFIG.MAX_JSON_SIZE_BYTES,
          label,
        );
        // Control JSON remains UTF-8. Detect a non-UTF-8 login before decoding:
        // ASCII UTF-16 without a BOM is also valid UTF-8 containing NUL bytes,
        // so relying on the UTF-8 decoder's catch would miss session loss.
        const encoding = attachmentTextEncoding(bytes.slice(0, 8), [
          response.headers.get("content-type") || "",
        ]);
        if (encoding !== "utf-8")
          inspectPortalRejection(new TextDecoder(encoding).decode(bytes));
        try {
          return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        } catch {
          if (encoding === "utf-8")
            inspectPortalRejection(new TextDecoder().decode(bytes));
          return fail(label + ": JSON cavabının UTF-8 baytları düzgün deyil.");
        }
      }

      function requestHeaders(
        accept = "application/json",
        extraHeaders: Record<string, string> = {},
      ): Record<string, string> {
        const token = sessionToken();
        const headers: Record<string, string> = {
          Authorization: `Bearer ${token}`,
          "x-authorization": `Bearer ${token}`,
          "X-Request-Id": makeRequestId(),
          Accept: accept,
          // S02268 sets this portal-specific header on every request,
          // including File Storage GETs and the PUT/POST read operations.
          accepts: "application/json",
          ...extraHeaders,
        };

        // S02268/S02272 forward encrypted device metadata when available.
        // Read it fresh, without retaining the values in reports or storage.
        const storedDevice = localStorage.getItem("device-info");
        if (!storedDevice) return headers;
        let device: unknown;
        try {
          device = JSON.parse(storedDevice);
        } catch {
          return fail("AVİS device-info JSON məlumatı düzgün deyil.");
        }
        if (device === null) return headers;
        if (typeof device !== "object" || Array.isArray(device))
          fail("AVİS device-info məlumatı obyekt olmalıdır.");
        for (const [property, header] of [
          ["ip", "X-Enc-Client-IP"],
          ["mac", "X-Enc-Client-Mac"],
          ["userName", "X-Enc-Client-UserName"],
        ] as const) {
          const value = (device as Record<string, unknown>)[property];
          if (value == null || value === "") continue;
          if (typeof value !== "string")
            fail("AVİS device-info sahəsi düzgün mətn deyil: " + property);
          try {
            headers[header] = new Headers({ [header]: value }).get(header)!;
          } catch {
            fail("AVİS device-info HTTP başlığı düzgün deyil: " + property);
          }
        }
        return headers;
      }

      async function apiGet(
        path: string,
        accept = "application/json",
        extraHeaders: Record<string, string> = {},
        beforeAttempt?: (retry: boolean) => Promise<void>,
      ): Promise<Response> {
        let lastError: unknown;

        for (let attempt = 0; attempt <= CONFIG.REQUEST_RETRIES; attempt++) {
          throwIfStopped();
          // Validate file prerequisites for the first request and each retry.
          // Keep this outside the transport catch so a failed check cannot retry.
          await beforeAttempt?.(attempt > 0);
          const headers = requestHeaders(accept, extraHeaders);

          try {
            const response = await boundedFetch(path, {
              method: "GET",
              credentials: "same-origin",
              headers,
            });

            if (
              attempt < CONFIG.REQUEST_RETRIES &&
              [429, 500, 502, 503, 504].includes(response.status)
            ) {
              void response.body?.cancel().catch(() => {});
              await delay(900 * (attempt + 1));
              continue;
            }

            return response;
          } catch (error) {
            lastError = error;
            if ((error as Error).name === "AvisSessionChangedError")
              throw error;
            throwIfStopped();
            if (attempt >= CONFIG.REQUEST_RETRIES) throw error;
            await delay(900 * (attempt + 1));
          }
        }

        throw lastError || new Error("API sorğusu uğursuz oldu.");
      }

      async function apiJson<T>(path: string, label: string): Promise<T> {
        const response = await apiGet(path);
        if (response.status !== 200 || response.headers.has("content-range")) {
          void response.body?.cancel().catch(() => {});
          fail(
            `${label} [${path}]: tam HTTP 200 JSON cavabı tələb olunur (HTTP ${response.status}).`,
          );
        }

        const contentType = response.headers.get("content-type") || "";
        if (!isJsonContentType(contentType)) {
          await inspectUnexpectedPortalBody(response);
          fail(
            `${label} [${path}]: JSON əvəzinə ${contentType || "naməlum content-type"} alındı.`,
          );
        }

        const data: unknown = parsePortalJson(
          await responseText(response, `${label} [${path}]`),
          `${label} [${path}]`,
        );
        if (attachmentResponseError(data) || hasApiError(data))
          fail(`${label} [${path}]: server xəta qaytardı.`);
        return data as T;
      }

      function isJsonContentType(value: string): boolean {
        return /^application\/(?:json|[a-z0-9!#$&^_.+-]+\+json)$/i.test(
          value.split(";", 1)[0]!.trim(),
        );
      }

      function parsePortalJson(text: string, label: string): unknown {
        // JSON.parse keeps only the last occurrence of a key. A duplicate
        // must not hide a different identity, private flag or business error.
        // Validate syntax first, then scan with an object-local key set.
        // Skip strings iteratively: a regex over multi-MiB values can overflow
        // the JS regex stack even though the response is within our 32 MiB limit.
        let data: unknown;
        try {
          data = JSON.parse(text);
        } catch {
          // A JSON Content-Type is not proof of a JSON body. Preserve a
          // session rejection even when a gateway mislabeled HTML/plain text.
          inspectPortalRejection(text);
          return fail(label + ": JSON cavabı düzgün deyil.");
        }
        if (typeof data === "string") plainResponseError(data);
        const scopes: (Set<string> | null)[] = [];
        let expectsKey = false;
        for (let index = 0; index < text.length; index++) {
          const token = text[index];
          if (token === "{") {
            scopes.push(new Set());
            expectsKey = true;
          } else if (token === "[") {
            scopes.push(null);
            expectsKey = false;
          } else if (token === "}" || token === "]") {
            scopes.pop();
            expectsKey = false;
          } else if (token === ",") {
            expectsKey = scopes.at(-1) instanceof Set;
          } else if (token === '"') {
            const start = index++;
            for (; index < text.length; index++) {
              if (text[index] === "\\") index++;
              else if (text[index] === '"') break;
            }
            if (expectsKey) {
              const scope = scopes.at(-1);
              const key = JSON.parse(text.slice(start, index + 1)) as string;
              if (scope?.has(key))
                fail(label + ": JSON cavabında təkrarlanan obyekt sahəsi var.");
              scope?.add(key);
            }
            expectsKey = false;
          }
        }
        // Latch an explicit session rejection here. The caller supplies the
        // operation-specific message for other business failures.
        attachmentResponseError(data);
        return data;
      }

      function hasApiError(data: unknown): boolean {
        if (!data || typeof data !== "object" || Array.isArray(data))
          return false;
        const result = data as Record<string, unknown>;
        return [
          "error",
          "errors",
          "applicationErrorCode",
          "validationException",
          "validationExceptions",
        ].some((key) => {
          const value = result[key];
          if (Array.isArray(value)) return value.length > 0;
          if (value && typeof value === "object")
            return Object.keys(value).length > 0;
          return (
            value !== undefined &&
            value !== null &&
            value !== false &&
            value !== ""
          );
        });
      }

      // Only the download/read operations call this helper. Mutations are
      // single-shot, and a transport success still needs a valid response body.
      async function apiMutation(
        method: "PUT" | "POST",
        path: string,
        body: unknown,
        label: string,
        task: Engine.DiscoveredTask,
      ): Promise<Engine.HttpMutationResult> {
        throwIfStopped();
        const headers = requestHeaders();

        const options: RequestInit = {
          method,
          credentials: "same-origin",
          headers,
        };

        if (body !== undefined) {
          headers["Content-Type"] = "application/json";
          options.body = JSON.stringify(body);
        }

        const response = await boundedFetch(path, options);
        if (!response.ok) {
          void response.body?.cancel().catch(() => {});
          fail(`${label} [${path}]: HTTP ${response.status}`);
        }
        if (response.status === 206 || response.headers.has("content-range")) {
          void response.body?.cancel().catch(() => {});
          fail(`${label} [${path}]: əməliyyatın cavabı natamamdır.`);
        }

        const contentType = response.headers.get("content-type") || "";
        let data: unknown = null;

        const text = (
          await responseText(response, `${label} [${path}]`)
        ).trim();
        if (text) {
          if (!isJsonContentType(contentType)) {
            inspectPortalRejection(text);
            fail(
              `${label} [${path}]: əməliyyat JSON əvəzinə naməlum cavab qaytardı.`,
            );
          }
          data = parsePortalJson(text, `${label} [${path}]`);
          if (!data || typeof data !== "object" || Array.isArray(data))
            fail(
              `${label} [${path}]: əməliyyatın JSON cavabı obyekt olmalıdır.`,
            );
          if (attachmentResponseError(data) || hasApiError(data))
            fail(`${label} [${path}]: server əməliyyat üçün xəta qaytardı.`);
          validateTaskIdentity(
            task,
            data as Engine.PortalResourceIdentity,
            undefined,
            `${label} [${path}]`,
          );
        }

        return {
          status: response.status,
          contentType,
          data,
        };
      }

      function apiPut(
        path: string,
        body: unknown,
        label: string,
        task: Engine.DiscoveredTask,
      ): Promise<Engine.HttpMutationResult> {
        return apiMutation("PUT", path, body, label, task);
      }

      function apiPost(
        path: string,
        body: unknown,
        label: string,
        task: Engine.DiscoveredTask,
      ): Promise<Engine.HttpMutationResult> {
        return apiMutation("POST", path, body, label, task);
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

      function isTaskKey(key: unknown): key is string {
        if (typeof key !== "string") return false;
        const parts = key.split("#");
        return (
          parts.length === 4 &&
          /^[A-Za-z][A-Za-z0-9_-]*$/.test(parts[0]!) &&
          parts.slice(1, 3).every(isPortalId) &&
          parts.every(
            (part) =>
              part.trim() === part &&
              part.length > 0 &&
              !/[\u0000-\u001F\u007F]/.test(part),
          )
        );
      }

      function parseTaskKey(
        key: unknown,
        row: HTMLElement | null,
        source: string,
      ): Engine.DiscoveredTask | null {
        if (!isTaskKey(key)) return null;
        const parts = key.split("#");

        const [taskType, documentId, taskId, taskStatus] = parts;
        if (!taskType || !documentId || !taskId || !taskStatus) return null;

        const titleElement =
          row?.querySelector<HTMLElement>('[data-testid^="name-"]') || row;
        const titleCopy = titleElement?.cloneNode(true) as
          | HTMLElement
          | undefined;
        for (const badge of titleCopy?.querySelectorAll(
          "[data-avis-tasktype-badge],.avis-tasktype-badge,table,[role='table'],[role='grid']",
        ) ?? [])
          badge.remove();
        const title =
          titleCopy?.textContent?.replace(/\s+/g, " ").trim() || "Adsız sənəd";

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
        const ownKeys = Object.keys(element || {});
        const fromProps = (props: Engine.ReactRowProps | null | undefined) =>
          [props?.["data-row-key"], props?.rowKey, props?.recordKey].filter(
            isTaskKey,
          );
        const hostKeys = ownKeys
          .filter((key) => key.startsWith("__reactProps$"))
          .flatMap((key) =>
            fromProps(
              (element as unknown as Record<string, Engine.ReactRowProps>)[key],
            ),
          );
        if (hostKeys.length) return [...new Set(hostKeys)];
        const found: string[] = [];

        for (const key of ownKeys) {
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
              const keys = fromProps(fiber.memoizedProps || fiber.pendingProps);
              if (!keys.length) continue;
              found.push(...keys);
              // A farther fiber may describe a different row or enclosing table.
              break;
            }
          }
        }

        return [...new Set(found)];
      }

      function resolveReactTaskKey(element: HTMLElement): string | null {
        const keys = readReactTaskKeys(element);
        // Status is part of S02409's row key and controls selectability too.
        if (keys.length > 1)
          fail(
            "Cədvəl sətirində ziddiyyətli tapşırıq açarları var; AVİS səhifəsini yeniləyib emalı yenidən başladın.",
          );
        return keys[0] ?? null;
      }

      function resolveTaskKey(element: HTMLElement): string | null {
        const row = element.closest<HTMLElement>("tr,[role='row']");
        // The actual row owns even deeply nested keyed attachment widgets.
        // Check its DOM/React identity before considering any child key.
        if (row?.hasAttribute("data-row-key"))
          return row.getAttribute("data-row-key");
        const rowKey = row ? resolveReactTaskKey(row) : null;
        if (rowKey) return rowKey;

        const ancestors: HTMLElement[] = [];
        let node: HTMLElement | null = element;
        for (
          let depth = 0;
          node && depth < 5;
          depth++, node = node.parentElement
        )
          ancestors.push(node);
        // Without an identified row, retain DOM ownership before React fallback.
        for (const ancestor of ancestors)
          if (ancestor.hasAttribute("data-row-key"))
            return ancestor.getAttribute("data-row-key");
        for (const ancestor of ancestors) {
          const key = resolveReactTaskKey(ancestor);
          if (key) return key;
        }
        return null;
      }

      function isVisibleTaskElement(element: HTMLElement): boolean {
        for (
          let node: HTMLElement | null = element;
          node;
          node = node.parentElement
        ) {
          if (
            node.hidden ||
            node.inert ||
            node.hasAttribute("inert") ||
            node.getAttribute("aria-hidden")?.toLowerCase() === "true"
          )
            return false;
          const style = getComputedStyle(node);
          if (
            style.display === "none" ||
            style.visibility === "hidden" ||
            style.visibility === "collapse" ||
            style.contentVisibility === "hidden" ||
            style.opacity === "0"
          )
            return false;
        }
        return true;
      }

      // S02409 and all four captured MHTML snapshots identify the main table.
      // Side panels and nested history/attachment tables are not queue rows.
      // Retain discovery on older portal layouts without this marker.
      const taskTables = [
        ...document.querySelectorAll<HTMLElement>('[data-testid="task-table"]'),
      ];
      const visibleTaskTables = taskTables.filter(isVisibleTaskElement);
      if (taskTables.length && visibleTaskTables.length !== 1)
        fail(
          visibleTaskTables.length
            ? "Birdən çox görünən tapşırıq cədvəli var; emal siyahısı birmənalı deyil."
            : "Tapşırıq cədvəli görünmür; aktiv siyahını açıb yenidən başladın.",
        );
      const taskTable = visibleTaskTables[0] ?? null;
      for (
        let node: HTMLElement | null = taskTable;
        node;
        node = node.parentElement
      ) {
        // S02409 passes isFetching to S02124's enclosing Spin. The portal
        // keeps its previous rows mounted while S02066 blurs that container.
        const spinning =
          node.classList.contains("vis-spin-nested-loading") &&
          [...node.querySelectorAll<HTMLElement>(".vis-spin-spinning")].some(
            (spinner) =>
              spinner.closest(".vis-spin-nested-loading") === node &&
              isVisibleTaskElement(spinner),
          );
        if (
          node.classList.contains("vis-spin-blur") ||
          node.getAttribute("aria-busy")?.trim().toLowerCase() === "true" ||
          spinning
        )
          fail(
            "Tapşırıq cədvəli yüklənir; yüklənmə bitəndən sonra yenidən başladın.",
          );
      }
      // Captured RcTable has separate header/body tables. Only its data
      // region owns queue rows; header/footer widgets must never take a limit.
      const capturedTable = taskTable?.classList.contains("vis-table");
      const taskBodies =
        taskTable && capturedTable
          ? [
              ...taskTable.querySelectorAll<HTMLElement>(
                ".vis-table-body,.vis-table-content",
              ),
            ].filter(
              (region) =>
                region.closest(".vis-table") === taskTable &&
                isVisibleTaskElement(region),
            )
          : [];
      const taskBody = taskBodies.length === 1 ? taskBodies[0]! : null;
      const dataTables = [
        ...(taskBody?.querySelectorAll<HTMLTableElement>("table") ?? []),
      ].filter(
        (table) =>
          table.closest(".vis-table") === taskTable &&
          table.closest(".vis-table-body,.vis-table-content") === taskBody &&
          !table.parentElement?.closest("table") &&
          isVisibleTaskElement(table),
      );
      const dataTable = dataTables.length === 1 ? dataTables[0]! : null;
      const dataBodies = [...(dataTable?.tBodies ?? [])].filter(
        isVisibleTaskElement,
      );
      const dataBody = dataBodies.length === 1 ? dataBodies[0]! : null;
      // A recognized RcTable must have one complete data region. Falling
      // back to its root during a mount could turn header widgets into tasks.
      if (capturedTable && (taskBodies.length !== 1 || !dataTable || !dataBody))
        fail(
          "Tapşırıq cədvəlinin məlumat hissəsi hazır deyil və ya birmənalı deyil; səhifəni yeniləyib yenidən başladın.",
        );
      const candidateElements = (
        taskBody ??
        taskTable ??
        document
      ).querySelectorAll<HTMLElement>(
        "[data-row-key],tr,[role='row'],[data-testid^='row-']",
      );

      const discovered: Engine.DiscoveredTask[] = [];
      const seenKeys = new Set();

      for (const element of candidateElements) {
        if (dataTable && element.closest("table") !== dataTable) continue;
        if (dataTable) {
          const section = element.closest("tr")?.parentElement;
          if (section !== dataBody) continue;
        }
        const enclosingRow = element
          .closest("tr,[role='row']")
          ?.parentElement?.closest("tr,[role='row']");
        if (taskTable && enclosingRow && taskTable.contains(enclosingRow))
          continue;
        if (!isVisibleTaskElement(element)) continue;
        const key = resolveTaskKey(element);
        if (key === null || seenKeys.has(key)) continue;
        seenKeys.add(key);
        const task = parseTaskKey(key, element, "DOM/React row key");
        if (task) discovered.push(task);
      }

      const eligibleTasks = discovered.filter(
        (task) => task.taskType && task.documentId && task.taskId,
      );

      const tasksByIdentity = new Map<string, Engine.DiscoveredTask>();
      for (const task of eligibleTasks) {
        const identity = task.taskType + "#" + task.taskId;
        const existing = tasksByIdentity.get(identity);
        if (existing && existing.documentId !== task.documentId)
          fail(
            "Cədvəl sətirləri eyni tapşırıq üçün fərqli sənədlər göstərir; AVİS səhifəsini yeniləyin.",
          );
        if (existing && existing.taskStatus !== task.taskStatus)
          fail(
            "Cədvəl sətirləri eyni tapşırıq üçün fərqli status göstərir; AVİS səhifəsini yeniləyin.",
          );
        if (!existing) tasksByIdentity.set(identity, task);
      }
      const uniqueTasks = [...tasksByIdentity.values()];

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
        ? supportedTasks.filter((task) =>
            selectedTaskTypeSet.has(task.taskType),
          )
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
        const oldNotice = document.getElementById(
          "avis-unknown-tasktype-notice",
        );
        oldNotice?.remove();
        if (!unknownGroups.length) return;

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

      const emptyPlaceholder = taskBody?.querySelector<HTMLElement>(
        ".vis-table-placeholder",
      );
      const confirmedEmpty =
        taskTable?.classList.contains("vis-table-empty") &&
        emptyPlaceholder &&
        isVisibleTaskElement(emptyPlaceholder) &&
        emptyPlaceholder.closest("table") === dataTable;
      if (!uniqueTasks.length && !confirmedEmpty) {
        const detailHint = location.pathname.includes("incoming-document")
          ? "Hazırda sənədin detal səhifəsindəsiniz. Tapşırıqlarım cədvəlinə qayıdın və ya həmin tapşırığın siyahı sətrini DOM-da görünən edin."
          : "Səhifədə data-row-key tapılmadı. Tapşırıqlarım cədvəlinin tam yükləndiyini yoxlayın.";
        fail(
          "Səhifədə yoxlanıla bilən tapşırıq sətri aşkar edilmədi. " +
            detailHint,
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
          for (const [prefix, uri] of declarations)
            renderedNext.set(prefix, uri);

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
        const matches = [...xmlDoc.getElementsByTagName("*")].filter(
          (element) =>
            element.getAttribute("Id") === id ||
            element.getAttribute("ID") === id ||
            element.getAttribute("id") === id ||
            element.getAttributeNS(
              "http://www.w3.org/XML/1998/namespace",
              "id",
            ) === id,
        );
        if (matches.length > 1)
          throw new Error("XML daxilində təkrarlanan ID: " + id);
        return matches[0] ?? null;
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

      function singleXmlChild(
        parent: Element | null | undefined,
        localName: string,
        namespaceURI: string,
      ): Element | null {
        const matches = [...(parent?.children ?? [])].filter(
          (element) =>
            element.localName === localName &&
            element.namespaceURI === namespaceURI,
        );
        return matches.length === 1 ? matches[0]! : null;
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
          /^META-INF\/signature[^/]*\.xml$/i.test(name),
        );
        if (!signatureName) {
          return {
            verified: false,
            status: "INVALID",
            error: "Signature XML tapılmadı.",
          };
        }

        const signatureXmlBytes = extracted.get(signatureName);
        if (
          !signatureXmlBytes ||
          signatureXmlBytes.byteLength > CONFIG.MAX_SIGNATURE_XML_BYTES
        )
          return {
            verified: false,
            status: "INVALID",
            error: "Signature XML ölçüsü maksimum limitdən böyükdür.",
          };
        let signatureXML: string;
        try {
          signatureXML = new TextDecoder("utf-8", { fatal: true }).decode(
            signatureXmlBytes,
          );
        } catch {
          return {
            verified: false,
            status: "INVALID",
            error: "Signature XML UTF-8 formatı düzgün deyil.",
          };
        }
        if (/<!DOCTYPE|<!ENTITY/i.test(signatureXML))
          return {
            verified: false,
            status: "INVALID",
            error: "Signature XML DTD/entity dəstəklənmir.",
          };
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
        if (!xmlDoc.documentElement)
          return {
            verified: false,
            status: "INVALID",
            error: "Signature XML elementi tapılmadı.",
          };
        const pending: { element: Element; depth: number }[] = [
          { element: xmlDoc.documentElement, depth: 1 },
        ];
        const xmlIds = new Set<string>();
        let elements = 0;
        while (pending.length) {
          const { element, depth } = pending.pop()!;
          if (
            ++elements > CONFIG.MAX_XML_ELEMENTS ||
            depth > CONFIG.MAX_XML_DEPTH
          )
            return {
              verified: false,
              status: "INVALID",
              error: "Signature XML struktur limiti keçildi.",
            };
          for (const id of [
            element.getAttribute("Id"),
            element.getAttribute("ID"),
            element.getAttribute("id"),
            element.getAttributeNS(
              "http://www.w3.org/XML/1998/namespace",
              "id",
            ),
          ]) {
            if (!id) continue;
            if (xmlIds.has(id))
              return {
                verified: false,
                status: "INVALID",
                error: "Signature XML təkrarlanan ID: " + id,
              };
            xmlIds.add(id);
          }
          for (const child of element.children)
            pending.push({ element: child, depth: depth + 1 });
        }

        const signature = [
          ...xmlDoc.getElementsByTagNameNS(DS_NS, "Signature"),
        ][0];
        const signedInfo = singleXmlChild(signature, "SignedInfo", DS_NS);
        const signatureValueElement = singleXmlChild(
          signature,
          "SignatureValue",
          DS_NS,
        );
        const keyInfo = singleXmlChild(signature, "KeyInfo", DS_NS);
        const keyValue = singleXmlChild(keyInfo, "KeyValue", DS_NS);
        const rsaKeyValue = singleXmlChild(keyValue, "RSAKeyValue", DS_NS);
        const x509Data = singleXmlChild(keyInfo, "X509Data", DS_NS);
        const certificateElement = [...(x509Data?.children ?? [])].find(
          (element) =>
            element.localName === "X509Certificate" &&
            element.namespaceURI === DS_NS,
        );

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
          singleXmlChild(
            signedInfo,
            "CanonicalizationMethod",
            DS_NS,
          )?.getAttribute("Algorithm") || null;
        const signatureMethod =
          singleXmlChild(signedInfo, "SignatureMethod", DS_NS)?.getAttribute(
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

        const modulusElement = singleXmlChild(rsaKeyValue, "Modulus", DS_NS);
        const exponentElement = singleXmlChild(rsaKeyValue, "Exponent", DS_NS);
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
          (element) =>
            element.localName === "Reference" && element.namespaceURI === DS_NS,
        );

        for (const reference of references) {
          const uri = reference.getAttribute("URI") || "";
          const digestMethod = singleXmlChild(reference, "DigestMethod", DS_NS);
          const digestValue = singleXmlChild(reference, "DigestValue", DS_NS);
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
          signature,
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

        const coveredFiles = new Set(
          referenceResults
            .filter(
              (reference) =>
                reference.status === "VALID" &&
                reference.uri &&
                !reference.uri.startsWith("#"),
            )
            .map((reference) => {
              try {
                return decodeURIComponent(reference.uri.replace(/^\/+/, ""));
              } catch {
                return reference.uri.replace(/^\/+/, "");
              }
            }),
        );
        const payloadFiles = [...extracted.keys()].filter(
          (name) =>
            name !== "mimetype" &&
            name !== "META-INF/manifest.xml" &&
            !name.endsWith("/") &&
            !/^META-INF\/signature[^/]*\.xml$/i.test(name),
        );
        const unsignedFiles = payloadFiles.filter(
          (name) => !coveredFiles.has(name),
        );

        const verified =
          rsaVerified &&
          certificateKeyMatches &&
          certificateDigestStatus === "VALID" &&
          referencesValid &&
          payloadFiles.length > 0 &&
          unsignedFiles.length === 0;

        return {
          verified,
          status: verified ? "VALID" : "INVALID",
          error: unsignedFiles.length
            ? "BDOC daxilində imzalanmamış fayllar: " + unsignedFiles.join(", ")
            : undefined,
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

      const CP437_HIGH =
        "\u00c7\u00fc\u00e9\u00e2\u00e4\u00e0\u00e5\u00e7\u00ea\u00eb\u00e8\u00ef\u00ee\u00ec\u00c4\u00c5\u00c9\u00e6\u00c6\u00f4\u00f6\u00f2\u00fb\u00f9\u00ff\u00d6\u00dc\u00a2\u00a3\u00a5\u20a7\u0192\u00e1\u00ed\u00f3\u00fa\u00f1\u00d1\u00aa\u00ba\u00bf\u2310\u00ac\u00bd\u00bc\u00a1\u00ab\u00bb\u2591\u2592\u2593\u2502\u2524\u2561\u2562\u2556\u2555\u2563\u2551\u2557\u255d\u255c\u255b\u2510\u2514\u2534\u252c\u251c\u2500\u253c\u255e\u255f\u255a\u2554\u2569\u2566\u2560\u2550\u256c\u2567\u2568\u2564\u2565\u2559\u2558\u2552\u2553\u256b\u256a\u2518\u250c\u2588\u2584\u258c\u2590\u2580\u03b1\u00df\u0393\u03c0\u03a3\u03c3\u00b5\u03c4\u03a6\u0398\u03a9\u03b4\u221e\u03c6\u03b5\u2229\u2261\u00b1\u2265\u2264\u2320\u2321\u00f7\u2248\u00b0\u2219\u00b7\u221a\u207f\u00b2\u25a0\u00a0";

      function zipEntryName(
        raw: Engine.ByteArray,
        flags: number,
        extra: Engine.ByteArray,
      ) {
        const utf8 = (bytes: Engine.ByteArray): string => {
          try {
            return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
          } catch {
            return fail("ZIP UTF-8 fayl adı düzgün deyil.");
          }
        };
        let unicodeName: string | null = null;
        const extraView = new DataView(
          extra.buffer,
          extra.byteOffset,
          extra.byteLength,
        );
        for (let p = 0; p < extra.length; ) {
          if (p + 4 > extra.length) fail("ZIP extra field sərhəd xətası.");
          const id = extraView.getUint16(p, true);
          const size = extraView.getUint16(p + 2, true);
          const start = p + 4;
          if (start + size > extra.length)
            fail("ZIP extra field ölçüsü düzgün deyil.");
          // Info-ZIP Unicode Path is usable only for the matching original name.
          if (
            id === 0x7075 &&
            size >= 5 &&
            extra[start] === 1 &&
            extraView.getUint32(start + 1, true) === crc32(raw)
          ) {
            const value = utf8(extra.subarray(start + 5, start + size));
            if (unicodeName !== null && unicodeName !== value)
              fail("ZIP Unicode Path adları ziddiyyətlidir.");
            unicodeName = value;
          }
          p = start + size;
        }
        const encodedName =
          flags & 0x800
            ? utf8(raw)
            : [...raw]
                .map((byte) =>
                  byte < 128
                    ? String.fromCharCode(byte)
                    : CP437_HIGH[byte - 128]!,
                )
                .join("");
        if (
          flags & 0x800 &&
          unicodeName !== null &&
          unicodeName !== encodedName
        )
          fail("ZIP UTF-8 və Unicode Path adları uyğun deyil.");
        return { name: unicodeName ?? encodedName, unicodeName, encodedName };
      }

      async function inspectZip(
        blob: Blob,
        fileName: string,
      ): Promise<Engine.FileVerification> {
        if (blob.size > CONFIG.MAX_VERIFY_SIZE_BYTES) {
          const isBdocExtension = /\.(adoc|bdoc)$/i.test(fileName);
          return {
            valid: false,
            type: isBdocExtension
              ? "BDOC_NOT_DEEP_VERIFIED"
              : "ZIP_NOT_DEEP_VERIFIED",
            error: `Arxiv ${CONFIG.MAX_VERIFY_SIZE_BYTES} baytlıq yoxlama limitini keçir; endirmə rədd edildi.`,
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
        if (totalEntries > CONFIG.MAX_ZIP_ENTRIES)
          fail("ZIP entry sayı maksimum limitdən böyükdür.");

        const decoder = new TextDecoder("utf-8");
        const entries: Engine.ZipEntry[] = [];
        const names = new Set();
        let offset = centralOffset;
        let totalUncompressed = 0;

        for (let i = 0; i < totalEntries; i++) {
          if (
            offset + 46 > centralOffset + centralSize ||
            u32(offset) !== 0x02014b50
          ) {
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
          const startDisk = u16(offset + 34);
          const localOffset = u32(offset + 42);
          if (startDisk !== 0) fail("Multi-disk ZIP entry dəstəklənmir.");
          if (
            offset + 46 + nameLength + extraLength + commentLength >
            centralOffset + centralSize
          )
            fail("Central Directory entry ölçüsü sərhəddən çıxır.");
          totalUncompressed += uncompressedSize;
          if (
            uncompressedSize > CONFIG.MAX_VERIFY_SIZE_BYTES ||
            totalUncompressed > CONFIG.MAX_VERIFY_SIZE_BYTES
          )
            fail("ZIP açılmış ölçüsü maksimum yoxlama limitindən böyükdür.");

          if (
            compressedSize === 0xffffffff ||
            uncompressedSize === 0xffffffff ||
            localOffset === 0xffffffff
          ) {
            fail("ZIP64 entry aşkarlandı.");
          }
          if (flags & 1) fail("Şifrələnmiş ZIP entry dəstəklənmir.");

          const nameBytes = new Uint8Array(buffer, offset + 46, nameLength);
          const extra = new Uint8Array(
            buffer,
            offset + 46 + nameLength,
            extraLength,
          );
          const { name, unicodeName } = zipEntryName(nameBytes, flags, extra);

          entries.push({
            name,
            rawName: nameBytes,
            unicodeName,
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
        const occupied: { start: number; end: number }[] = [];

        for (const entry of entries) {
          const p = entry.localOffset;
          if (p + 30 > centralOffset || u32(p) !== 0x04034b50) {
            fail("Local ZIP header xətası: " + entry.name);
          }

          const localMethod = u16(p + 8);
          const localFlags = u16(p + 6);
          const localNameLength = u16(p + 26);
          const localExtraLength = u16(p + 28);
          if (
            localFlags & 8 &&
            (u32(p + 14) !== 0 || u32(p + 18) !== 0 || u32(p + 22) !== 0)
          )
            fail(
              "ZIP data descriptor üçün local CRC/ölçü sahələri sıfır olmalıdır.",
            );
          if (
            !(localFlags & 8) &&
            (u32(p + 14) !== entry.expectedCRC ||
              u32(p + 18) !== entry.compressedSize ||
              u32(p + 22) !== entry.uncompressedSize)
          )
            fail(
              "Local və Central Directory CRC/ölçü header-ləri uyğun deyil: " +
                entry.name,
            );
          if (p + 30 + localNameLength + localExtraLength > centralOffset)
            fail("Local ZIP fayl adı/extra field sərhəd xətası.");
          const localNameBytes = new Uint8Array(
            buffer,
            p + 30,
            localNameLength,
          );
          const localExtra = new Uint8Array(
            buffer,
            p + 30 + localNameLength,
            localExtraLength,
          );
          const localName = zipEntryName(
            localNameBytes,
            localFlags,
            localExtra,
          );

          if (
            !equalBytes(localNameBytes, entry.rawName) ||
            localMethod !== entry.method ||
            localFlags !== entry.flags
          ) {
            fail(
              "Local və Central Directory header-ləri uyğun deyil: " +
                entry.name,
            );
          }
          if (
            entry.unicodeName !== null &&
            localName.unicodeName !== null &&
            entry.unicodeName !== localName.unicodeName
          )
            fail("ZIP Unicode Path header-ləri uyğun deyil.");
          entry.name = entry.unicodeName ?? localName.unicodeName ?? entry.name;
          // Extractors may use either name. Check and reserve both aliases,
          // so a Unicode hint cannot hide traversal or duplicate legacy paths.
          const aliases = new Set([entry.name, localName.encodedName]);
          for (const name of aliases) {
            if (!name) fail("ZIP fayl adı boşdur.");
            const path = name.endsWith("/") ? name.slice(0, -1) : name;
            if (
              /[\\:\u0000-\u001f\u007f]/.test(path) ||
              path
                .split("/")
                .some((part) => !part || part === "." || part === "..")
            )
              fail("ZIP fayl yolu təhlükəli və ya qeyri-müəyyəndir: " + name);
            if (name.endsWith("/") !== entry.name.endsWith("/"))
              fail("ZIP Unicode Path fayl/qovluq növü uyğun deyil.");
            if (names.has(name))
              fail("ZIP daxilində təkrarlanan fayl adı: " + name);
          }
          if (
            aliases.size > 1 &&
            [...aliases].some(
              (name) =>
                name === "mimetype" ||
                name === "META-INF/manifest.xml" ||
                /^META-INF\/signature[^/]*\.xml$/i.test(name),
            )
          )
            fail("ZIP metadata faylının Unicode Path adı uyğun deyil.");
          if (entry.name.endsWith("/") && entry.uncompressedSize !== 0)
            fail("ZIP qovluq entry-si fayl məlumatı daşıyır: " + entry.name);
          for (const name of aliases) names.add(name);

          const start = p + 30 + localNameLength + localExtraLength;
          const end = start + entry.compressedSize;
          if (end > centralOffset)
            fail("ZIP entry sərhəddən kənara çıxır: " + entry.name);
          let recordEnd = end;
          if (localFlags & 8) {
            const matchesDescriptor = (at: number) =>
              at + 12 <= centralOffset &&
              u32(at) === entry.expectedCRC &&
              u32(at + 4) === entry.compressedSize &&
              u32(at + 8) === entry.uncompressedSize;
            if (
              end + 16 <= centralOffset &&
              u32(end) === 0x08074b50 &&
              matchesDescriptor(end + 4)
            )
              recordEnd = end + 16;
            else if (matchesDescriptor(end)) recordEnd = end + 12;
            else
              fail(
                "ZIP data descriptor yoxdur və ya CRC/ölçü uyğun deyil: " +
                  entry.name,
              );
          }
          occupied.push({ start: p, end: recordEnd });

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
            bytes = await readLimitedStream(
              stream,
              Math.min(entry.uncompressedSize, CONFIG.MAX_VERIFY_SIZE_BYTES),
              "ZIP açılmış faylı",
            );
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

        occupied.sort((a, b) => a.start - b.start);
        for (let i = 1; i < occupied.length; i++)
          if (occupied[i]!.start < occupied[i - 1]!.end)
            fail("ZIP local entry sahələri üst-üstə düşür.");

        const mimeBytes = extracted.get("mimetype");
        const mimeType = mimeBytes ? decoder.decode(mimeBytes).trim() : null;
        const isBdoc = mimeType === "application/vnd.bdoc-1.0";

        if (!isBdoc) {
          if (/\.(adoc|bdoc)$/i.test(fileName))
            return {
              valid: false,
              type: "BDOC",
              error:
                "ADOC/BDOC mimetype yoxdur və ya dəstəklənmir; adi ZIP imza təsdiqini əvəz etmir.",
            };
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
            error:
              "BDOC kriptoqrafik imza yoxlaması konfiqurasiyada söndürülüb.",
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

      function isHtmlContentType(value: string): boolean {
        return /^(?:text\/html|application\/xhtml\+xml)$/i.test(
          value.split(";", 1)[0]!.trim(),
        );
      }

      function isHtmlFileName(value: string): boolean {
        return /\.(?:html?|xhtml)$/i.test(value.trim().replace(/[.\s]+$/, ""));
      }

      function isJsonFileContentType(value: string): boolean {
        return (
          isJsonContentType(value) || /^text\/json(?:\s*;|\s*$)/i.test(value)
        );
      }

      function attachmentDocumentKinds(aliases: readonly Engine.Attachment[]) {
        const names = aliases
          .flatMap((alias) => [alias.name, alias.fileName])
          .filter((name): name is string => typeof name === "string")
          .map((name) => name.trim().replace(/[.\s]+$/, ""));
        const types = aliases
          .map((alias) => alias.contentType)
          .filter((type): type is string => typeof type === "string")
          .map((type) => type.split(";", 1)[0]!.trim().toLowerCase());
        return {
          html: names.some(isHtmlFileName) || types.some(isHtmlContentType),
          json:
            names.some((name) =>
              /\.(?:json|jsonld|geojson|topojson|ipynb|har)$/i.test(name),
            ) || types.some(isJsonFileContentType),
          problemJson: types.includes("application/problem+json"),
          text:
            names.some((name) =>
              /\.(?:txt|log|csv|tsv|md|markdown|yaml|yml|jsonl|ndjson)$/i.test(
                name,
              ),
            ) ||
            types.some((type) =>
              /^(?:text\/(?:plain|csv|tab-separated-values|markdown|yaml)|application\/(?:yaml|x-yaml|x-ndjson))$/.test(
                type,
              ),
            ),
          xml:
            names.some((name) => /\.(?:xml|svg)$/i.test(name)) ||
            types.some((type) =>
              /^(?:(?:text|application)\/xml|image\/svg\+xml)$/.test(type),
            ),
          officeHtml:
            names.some((name) => /\.(?:doc|xls)$/i.test(name)) ||
            types.some((type) =>
              /^(?:application\/msword|application\/vnd\.ms-excel)$/.test(type),
            ),
        };
      }

      function attachmentTextEncoding(
        bytes: Uint8Array,
        types: readonly string[],
      ): string {
        if (bytes[0] === 0xff && bytes[1] === 0xfe) return "utf-16le";
        if (bytes[0] === 0xfe && bytes[1] === 0xff) return "utf-16be";
        if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf)
          return "utf-8";
        // Paired ASCII/NUL bytes are stronger evidence than a proxy's charset.
        // Require two complete code units; a short/unknown binary prefix must
        // not accidentally select UTF-16. Original download bytes stay intact.
        const ascii = (byte: number | undefined) =>
          byte !== undefined &&
          (byte === 9 ||
            byte === 10 ||
            byte === 13 ||
            (byte >= 32 && byte <= 126));
        if (
          bytes[0] === 0 &&
          ascii(bytes[1]) &&
          bytes[2] === 0 &&
          ascii(bytes[3])
        )
          return "utf-16be";
        if (
          ascii(bytes[0]) &&
          bytes[1] === 0 &&
          ascii(bytes[2]) &&
          bytes[3] === 0
        )
          return "utf-16le";
        for (const type of types) {
          const charset = /;\s*charset\s*=\s*(?:"([^"]+)"|([^;\s]+))/i.exec(
            type,
          );
          const label = charset?.[1] ?? charset?.[2];
          if (label) {
            try {
              return new TextDecoder(label).encoding;
            } catch {
              // Unknown HTTP charset does not change the original file bytes.
            }
          }
        }
        return "utf-8";
      }

      async function attachmentTextPrefix(
        blob: Blob,
        encoding: string,
      ): Promise<string> {
        const decoder = new TextDecoder(encoding);
        const chunkSize = 8192;
        let prefix = "";
        let mode: "preamble" | "comment" | "instruction" | "content" =
          "preamble";
        // Scan leading whitespace/comments incrementally. A long comment must
        // neither reject a real letter nor conceal a login page past 4 KiB.
        for (let offset = 0; offset < blob.size; offset += chunkSize) {
          throwIfStopped();
          sessionToken();
          prefix += decoder.decode(
            await blob.slice(offset, offset + chunkSize).arrayBuffer(),
            {
              stream: offset + chunkSize < blob.size,
            },
          );
          while (mode !== "content") {
            if (mode === "comment" || mode === "instruction") {
              const endToken = mode === "comment" ? "-->" : "?>";
              const end = prefix.indexOf(endToken);
              if (end < 0) {
                prefix = prefix.slice(-(endToken.length - 1));
                break;
              }
              prefix = prefix.slice(end + endToken.length);
              mode = "preamble";
            }
            prefix = prefix.trimStart();
            if (!prefix || (prefix.length < 4 && "<!--".startsWith(prefix)))
              break;
            if (prefix.startsWith("<!--")) {
              prefix = prefix.slice(4);
              mode = "comment";
            } else if (prefix.startsWith("<?")) {
              prefix = prefix.slice(2);
              mode = "instruction";
            } else mode = "content";
          }
          if (mode === "content" && prefix.length >= chunkSize)
            return prefix.slice(0, chunkSize);
        }
        return mode === "content" ? prefix : "";
      }

      function attachmentResponseError(
        data: unknown,
        depth = 0,
      ): string | null {
        if (depth > 8)
          return "Server xəta cavabının iç-içə quruluşu yoxlama həddini keçir.";
        const items = Array.isArray(data) ? data : [data];
        let rejection: string | null = null;
        for (const item of items) {
          if (depth > 0 && Array.isArray(item)) {
            const error = attachmentResponseError(item, depth + 1);
            if (error) rejection = error;
            continue;
          }
          // Strings nested under error/errors still carry explicit failures.
          // Ordinary document arrays and strings are not error envelopes.
          if (depth > 0 && typeof item === "string") {
            const error = plainResponseError(item);
            if (error) rejection = error;
          }
          if (!item || typeof item !== "object" || Array.isArray(item))
            continue;
          const value = item as Record<string, unknown>;
          const hasMessage = [
            "error",
            "message",
            "title",
            "detail",
            "errors",
          ].some((key) =>
            typeof value[key] === "string"
              ? !!value[key]
              : Array.isArray(value[key]) && value[key].length > 0,
          );
          const status = [value.status, value.statusCode, value.code]
            .map(Number)
            .find(
              (code) => Number.isInteger(code) && code >= 400 && code <= 599,
            );
          // An isolated field called "error" is valid document data. A portal
          // error code, explicit failed operation, or HTTP problem envelope is
          // ambiguous even in a declared document: refuse it conservatively.
          const portalError = [
            "applicationErrorCode",
            "validationException",
            "validationExceptions",
          ].some((key) => hasApiError({ [key]: value[key] }));
          const errorEnvelope = Object.keys(value).every((key) =>
            [
              "error",
              "errors",
              "message",
              "title",
              "detail",
              "type",
              "instance",
              "success",
              "status",
              "statusCode",
              "code",
              "timestamp",
              "path",
              "requestId",
              "traceId",
              "error_description",
              "error_uri",
            ].includes(key),
          );
          // Inspect nested errors only in an error envelope. A report can
          // legitimately embed example responses alongside its own data.
          if (errorEnvelope) {
            for (const message of [
              value.error,
              value.errors,
              value.message,
              value.title,
              value.detail,
              value.code,
            ])
              if (typeof message === "string") {
                const error = plainResponseError(message);
                if (error) rejection = error;
              }
            for (const nested of [value.error, value.errors]) {
              if (!nested || typeof nested !== "object") continue;
              const error = attachmentResponseError(nested, depth + 1);
              if (error) rejection = error;
            }
          }
          // A described error is still an error envelope. Do not let auxiliary
          // fields disable authentication checks or turn it into a JSON file.
          // Additional document fields deliberately keep examples as data.
          const describedError =
            errorEnvelope &&
            typeof value.error === "string" &&
            value.error.trim() !== "" &&
            [value.error_description, value.error_uri].some(
              (value) => typeof value === "string" && value.trim() !== "",
            );
          if (describedError && typeof value.error_description === "string")
            plainResponseError(value.error_description);
          const bareError =
            errorEnvelope &&
            [value.error, value.message].some(
              (message) =>
                typeof message === "string" &&
                /^(?:internal server error|bad gateway|service unavailable|unavailable|(?:file |document |page )?not found|access denied|unauthorized|session expired)[.!]?$/i.test(
                  message.trim(),
                ),
            );
          if (
            (status && hasMessage) ||
            portalError ||
            bareError ||
            describedError ||
            (value.success === false && (hasMessage || hasApiError(value)))
          ) {
            if (
              status === 401 ||
              (bareError &&
                [value.error, value.message].some(
                  (message) =>
                    typeof message === "string" &&
                    /^(?:unauthorized|session expired)[.!]?$/i.test(
                      message.trim(),
                    ),
                ))
            )
              throw sessionChanged(
                "Fayl əvəzinə girişin itirildiyini bildirən server cavabı alındı (401).",
              );
            rejection =
              "Fayl əvəzinə strukturlaşdırılmış server xəta cavabı alındı.";
          }
        }
        return rejection;
      }

      async function inspectUnexpectedPortalBody(
        response: Response,
      ): Promise<void> {
        const bytes = await readResponse(response, CONFIG.MAX_JSON_SIZE_BYTES);
        const encoding = attachmentTextEncoding(bytes.slice(0, 8), [
          response.headers.get("content-type") || "",
        ]);
        const text = new TextDecoder(encoding).decode(bytes);
        inspectPortalRejection(text);
      }

      function inspectPortalRejection(text: string): void {
        textResponseError(text);
      }

      function textResponseError(
        text: string,
        declaredHtml = false,
      ): string | null {
        let data: unknown;
        try {
          data = JSON.parse(text);
        } catch {
          /* Text and markup documents need not be JSON. */
        }
        const error =
          (typeof data === "string" ? plainResponseError(data) : null) ||
          attachmentResponseError(data) ||
          plainResponseError(text);
        // Markup embedded in valid JSON remains document data. Generic binary
        // MIME still needs this check when its complete body is decodable text:
        // a gateway may put prose before its HTML error heading.
        if (error) return error;
        if (data === undefined && /<[a-z!?][\s\S]*>/i.test(text))
          return markupResponseError(text, declaredHtml);
        return null;
      }

      function markupResponseError(
        text: string,
        declaredHtml = false,
      ): string | null {
        const xhtmlNamespace = "http://www.w3.org/1999/xhtml";
        let xhtml: Element | undefined;
        const htmlElement =
          /^(?:html|head|body|title|meta|link|style|script|div|span|p|h[1-6]|table|thead|tbody|tr|td|th|section|article|main|header|footer|form|input|button|a|img|ul|ol|li|pre|br|hr|b|strong|em|iframe|frameset|center|font|small|big|i|u|s|label|select|textarea|fieldset|legend|dl|dt|dd|blockquote|address|nav|aside|figure|details|summary)$/i;
        // XML document fields must not be interpreted as HTML headings/forms.
        // Recognize Error/SOAP envelopes before the HTML parser loses namespaces.
        if (text.trimStart().startsWith("<")) {
          const xml = new DOMParser().parseFromString(text, "application/xml");
          const xmlRoot = xml.documentElement;
          const soap = new Set([
            "http://schemas.xmlsoap.org/soap/envelope/",
            "http://www.w3.org/2003/05/soap-envelope",
          ]);
          if (xmlRoot && !xml.getElementsByTagName("parsererror").length) {
            if (
              (/^(?:error|fault|exception)$/i.test(xmlRoot.localName) &&
                [...xmlRoot.children].some((node) =>
                  /^(?:code|message|faultcode|faultstring)$/i.test(
                    node.localName,
                  ),
                )) ||
              (soap.has(xmlRoot.namespaceURI || "") &&
                [...xml.getElementsByTagNameNS(xmlRoot.namespaceURI, "Fault")]
                  .length > 0)
            ) {
              for (const node of xml.getElementsByTagName("*")) {
                if (
                  /^(?:code|status|statuscode|message|faultcode|faultstring|text|reason)$/i.test(
                    node.localName,
                  )
                ) {
                  const value = (node.textContent || "").trim();
                  plainResponseError(value);
                  if (
                    /^(?:code|status|statuscode)$/i.test(node.localName) &&
                    value === "401"
                  )
                    throw sessionChanged(
                      "Fayl əvəzinə girişin itirildiyini bildirən XML cavabı alındı (401).",
                    );
                }
              }
              return "Fayl əvəzinə serverin XML/SOAP xəta cavabı alındı.";
            }
            if (!declaredHtml && !htmlElement.test(xmlRoot.localName))
              return null;
            if (
              xmlRoot.namespaceURI === xhtmlNamespace &&
              htmlElement.test(xmlRoot.localName)
            )
              xhtml = xmlRoot;
          }
        }
        // Template contents are inert, including images, scripts and frames.
        // Never attach this tree to the live page or parse as an active document.
        const template = document.createElement("template");
        if (xhtml) template.content.append(xhtml);
        else template.innerHTML = text;
        // XHTML prefixes are arbitrary. Inspect the parsed namespace/localName
        // instead of letting the HTML parser turn x:title into an unknown tag.
        // Ordinary XML records retain their own semantics, including title/form.
        const content = template.content;
        const root = content.firstElementChild;
        const elements = (names: string) => {
          const selected = new Set(names.split(","));
          return [...content.querySelectorAll("*")].filter(
            (node) =>
              selected.has(node.localName.toLowerCase()) &&
              (!xhtml || node.namespaceURI === xhtmlNamespace),
          );
        };
        const headings = elements("title,h1,h2").map((node) =>
          (node.textContent || "").replace(/\s+/g, " ").trim(),
        );
        if (
          elements("input").some((input) => {
            if (input.getAttribute("type")?.toLowerCase() !== "password")
              return false;
            for (
              let parent = input.parentElement;
              parent;
              parent = parent.parentElement
            )
              if (
                parent.localName.toLowerCase() === "form" &&
                (!xhtml || parent.namespaceURI === xhtmlNamespace)
              )
                return true;
            return false;
          }) ||
          headings.some((heading) =>
            /^(?:(?:http(?: error)?\s*)?401\s*[-:]?\s*)?(?:login|log in|sign in|session expired|unauthorized|authentication required|giriş|daxil ol)(?:\s*[-|–].*)?$/i.test(
              heading,
            ),
          )
        )
          throw sessionChanged(
            "Fayl əvəzinə giriş/sessiya səhifəsi alındı; portala yenidən daxil olun.",
          );
        // Presentation code and head text must not conceal a bare error body.
        // This only changes the inert inspection tree, never the saved bytes.
        for (const node of elements("script,style,template,title"))
          node.remove();
        const joinedText = content.textContent || "";
        // textContent concatenates <p>Bad</p><p>Gateway</p> and ignores <br>.
        // Inspect block separators as whitespace as well as the joined form;
        // inline formatting can split a word without introducing a space.
        for (const node of elements(
          "br,hr,p,div,section,article,main,header,footer,li,dt,dd,tr,td,th,pre,blockquote,h1,h2,h3,h4,h5,h6",
        )) {
          node.before(" ");
          node.after(" ");
        }
        const bodyError =
          declaredHtml || !root || htmlElement.test(root.localName)
            ? plainResponseError(joinedText) ||
              plainResponseError(content.textContent || "")
            : null;
        if (bodyError) return bodyError;
        if (
          headings.some((heading) =>
            /^(?:(?:error|http(?: error)?)\s*[: -]?\s*[45]\d\d\b.*|(?:[45]\d\d\s*[-:]?\s*)?(?:internal server error|bad gateway|service unavailable|gateway time[- ]?out|access denied|forbidden|(?:file |page )?not found|bad request|request timeout)(?:\s*[-|:].*)?)$/i.test(
              heading,
            ),
          )
        )
          return "Fayl əvəzinə serverin HTML xəta səhifəsi alındı.";
        if (
          root &&
          /^(?:error|fault|exception)$/i.test(root.localName) &&
          root.querySelector("code,Code,message,Message,faultcode,faultstring")
        )
          return "Fayl əvəzinə serverin XML xəta cavabı alındı.";
        return null;
      }

      function plainResponseError(text: string): string | null {
        const value = text.replace(/\s+/g, " ").trim();
        if (
          /^(?:(?:http(?: error)?\s*)?401(?:\s*[-:]\s*|\s+))?(?:unauthorized|session[_ -]?expired|authentication[_ -]?required|invalid[_ -]?token|expired[_ -]?token|token[_ -]?expired)[.!]?$/i.test(
            value,
          )
        )
          throw sessionChanged(
            "Fayl əvəzinə girişin itirildiyini bildirən mətn cavabı alındı.",
          );
        return /^(?:(?:http(?: error)?\s*)?[45]\d\d\s*[-:]?\s*)?(?:internal server error|bad gateway|service unavailable|storage unavailable|gateway time[- ]?out|access denied|forbidden|(?:file |document |page )?not found|bad request|request timeout)[.!]?$/i.test(
          value,
        )
          ? "Fayl əvəzinə serverin mətn xəta cavabı alındı."
          : null;
      }

      async function inspectPdf(blob: Blob): Promise<Engine.FileVerification> {
        const header = await blob.slice(0, 16).text();
        if (!/^%PDF-\d\.\d(?:\s|$)/.test(header))
          return {
            valid: false,
            type: "PDF",
            error: "PDF imzası düzgün deyil.",
          };
        const tail = await blob.slice(Math.max(0, blob.size - 65536)).text();
        const trailer = /startxref\s+(\d+)\s+%%EOF[\x00\t\r\n ]*$/.exec(tail);
        const offset = trailer ? Number(trailer[1]) : NaN;
        if (!Number.isSafeInteger(offset) || offset < 8 || offset >= blob.size)
          return {
            valid: false,
            type: "PDF",
            error:
              "PDF natamamdır: EOF/startxref sonluğu yoxdur və ya düzgün deyil.",
          };
        const xref = await blob.slice(offset, offset + 4096).text();
        if (
          !/^xref\s+\d+\s+\d+\b/.test(xref) &&
          !(/^\d+\s+\d+\s+obj\b/.test(xref) && /\/Type\s*\/XRef\b/.test(xref))
        )
          return {
            valid: false,
            type: "PDF",
            error: "PDF startxref ünvanında xref cədvəli/axını tapılmadı.",
          };
        return {
          valid: true,
          type: "PDF",
          note: "Başlıq, EOF və xref ünvanı yoxlanılıb; bütün PDF obyektlərinin düzgünlüyü yoxlanılmayıb.",
        };
      }

      async function inspectBinaryStructure(
        blob: Blob,
        kind: string,
      ): Promise<Engine.FileVerification> {
        if (blob.size > CONFIG.MAX_VERIFY_SIZE_BYTES)
          fail(kind + " struktur yoxlama limitini keçir.");
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const view = new DataView(bytes.buffer);
        const need = (ok: boolean) => {
          if (!ok)
            fail(
              kind + " faylı natamamdır və ya strukturu/CRC-si düzgün deyil.",
            );
        };
        const u32 = (p: number, le = true) => {
          need(p >= 0 && p + 4 <= bytes.length);
          return view.getUint32(p, le);
        };
        const u16 = (p: number, le = true) => {
          need(p >= 0 && p + 2 <= bytes.length);
          return view.getUint16(p, le);
        };
        const u64 = (p: number, le = true) => {
          need(p >= 0 && p + 8 <= bytes.length);
          const n = Number(view.getBigUint64(p, le));
          need(Number.isSafeInteger(n));
          return n;
        };
        const ascii = (p: number, length: number) =>
          new TextDecoder().decode(bytes.subarray(p, p + length));
        if (kind === "PNG") {
          let p = 8,
            count = 0,
            data = false,
            ended = false;
          while (p < bytes.length) {
            const size = u32(p, false),
              end = p + 12 + size;
            need(end <= bytes.length);
            const type = ascii(p + 4, 4);
            need(crc32(bytes.subarray(p + 4, end - 4)) === u32(end - 4, false));
            if (count++ === 0)
              need(
                type === "IHDR" &&
                  size === 13 &&
                  u32(p + 8, false) > 0 &&
                  u32(p + 12, false) > 0,
              );
            else need(type !== "IHDR");
            if (type === "IDAT" && size) data = true;
            p = end;
            if (type === "IEND") {
              need(size === 0 && data && p === bytes.length);
              ended = true;
              break;
            }
          }
          need(ended);
        } else if (kind === "JPEG") {
          let p = 2,
            frame = false,
            scan = false,
            ended = false;
          while (p < bytes.length) {
            need(bytes[p++] === 0xff);
            while (bytes[p] === 0xff) p++;
            const marker = bytes[p++];
            if (marker === 0xd9) {
              ended = true;
              break;
            }
            need(marker !== undefined && marker !== 0 && marker !== 0xd8);
            if (marker === 1 || (marker! >= 0xd0 && marker! <= 0xd7)) continue;
            const size = u16(p, false);
            need(size >= 2 && p + size <= bytes.length);
            if (
              [
                0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb,
                0xcd, 0xce, 0xcf,
              ].includes(marker!)
            ) {
              need(size >= 8 && u16(p + 3, false) > 0 && u16(p + 5, false) > 0);
              frame = true;
            }
            p += size;
            if (marker === 0xda) {
              need(frame);
              scan = true;
              // Entropy-coded bytes escape FF as FF00; restart markers belong
              // to the scan. Stop at the next real marker (progressive scans too).
              while (p < bytes.length) {
                if (bytes[p] !== 0xff) {
                  p++;
                  continue;
                }
                const next = bytes[p + 1];
                if (
                  next === 0 ||
                  (next !== undefined && next >= 0xd0 && next <= 0xd7)
                ) {
                  p += 2;
                  continue;
                }
                break;
              }
            }
          }
          need(frame && scan && ended);
        } else if (kind === "GIF") {
          need(bytes.length >= 14 && u16(6) > 0 && u16(8) > 0);
          let p =
            13 + (bytes[10]! & 0x80 ? 3 * 2 ** ((bytes[10]! & 7) + 1) : 0);
          let image = false,
            ended = false;
          const blocks = () => {
            while (true) {
              need(p < bytes.length);
              const size = bytes[p++]!;
              if (!size) break;
              p += size;
              need(p <= bytes.length);
            }
          };
          while (p < bytes.length) {
            const type = bytes[p++];
            if (type === 0x3b) {
              ended = true;
              break;
            }
            if (type === 0x21) {
              need(p < bytes.length);
              p++;
              blocks();
            } else if (type === 0x2c) {
              need(p + 9 <= bytes.length && u16(p + 4) > 0 && u16(p + 6) > 0);
              const packed = bytes[p + 8]!;
              p += 9;
              if (packed & 0x80) p += 3 * 2 ** ((packed & 7) + 1);
              need(p < bytes.length && bytes[p]! >= 2 && bytes[p]! <= 8);
              p++;
              need(bytes[p] !== 0);
              blocks();
              image = true;
            } else need(false);
          }
          need(image && ended && p === bytes.length);
        } else if (kind === "TIFF") {
          const le = bytes[0] === 0x49;
          const big = u16(2, le) === 43;
          if (big) need(u16(4, le) === 8 && u16(6, le) === 0);
          let p = big ? u64(8, le) : u32(4, le);
          need(p >= (big ? 16 : 8));
          const seen = new Set<number>();
          while (p) {
            need(!seen.has(p) && seen.size < CONFIG.MAX_ZIP_ENTRIES);
            seen.add(p);
            const count = big ? u64(p, le) : u16(p, le);
            need(count > 0);
            const end = p + (big ? 8 : 2) + count * (big ? 20 : 12);
            need(end + (big ? 8 : 4) <= bytes.length);
            const regions = new Map<number, number[]>();
            const widths: Record<number, number> = {
              1: 1,
              2: 1,
              3: 2,
              4: 4,
              5: 8,
              6: 1,
              7: 1,
              8: 2,
              9: 4,
              10: 8,
              11: 4,
              12: 8,
              13: 4,
              16: 8,
              17: 8,
              18: 8,
            };
            for (let i = 0; i < count; i++) {
              const entry = p + (big ? 8 : 2) + i * (big ? 20 : 12);
              const tag = u16(entry, le),
                type = u16(entry + 2, le);
              const items = big ? u64(entry + 4, le) : u32(entry + 4, le);
              const width = widths[type];
              if (!width) continue; // Extension field types are not decoded.
              const size = items * width,
                inline = entry + (big ? 12 : 8);
              const data =
                size <= (big ? 8 : 4)
                  ? inline
                  : big
                    ? u64(inline, le)
                    : u32(inline, le);
              need(
                Number.isSafeInteger(size) &&
                  data <= bytes.length &&
                  size <= bytes.length - data,
              );
              if ([273, 279, 324, 325, 513, 514].includes(tag)) {
                need(
                  [3, 4, 16].includes(type) && items <= CONFIG.MAX_ZIP_ENTRIES,
                );
                regions.set(
                  tag,
                  Array.from({ length: items }, (_, index) =>
                    width === 2
                      ? u16(data + index * width, le)
                      : width === 4
                        ? u32(data + index * width, le)
                        : u64(data + index * width, le),
                  ),
                );
              }
            }
            for (const [offsetTag, sizeTag] of [
              [273, 279],
              [324, 325],
              [513, 514],
            ] as const) {
              const offsets = regions.get(offsetTag),
                sizes = regions.get(sizeTag);
              if (!offsets && !sizes) continue;
              need(
                !!offsets &&
                  !!sizes &&
                  offsets!.length > 0 &&
                  offsets!.length === sizes!.length,
              );
              for (let i = 0; i < offsets!.length; i++)
                need(
                  offsets![i]! <= bytes.length &&
                    sizes![i]! <= bytes.length - offsets![i]!,
                );
            }
            p = big ? u64(end, le) : u32(end, le);
          }
        } else if (kind === "CFB") {
          const version = u16(26),
            shift = u16(30);
          need(
            u16(28) === 0xfffe &&
              ((version === 3 && shift === 9) ||
                (version === 4 && shift === 12)) &&
              u16(32) === 6,
          );
          const sector = 2 ** shift;
          need(bytes.length >= sector * 3 && bytes.length % sector === 0);
          need(
            u32(44) > 0 &&
              u32(44) < bytes.length / sector &&
              (u32(48) + 2) * sector <= bytes.length,
          );
        } else if (kind === "7Z") {
          need(bytes.length >= 32 && bytes[6] === 0);
          need(u32(8) === crc32(bytes.subarray(12, 32)));
          const start = 32 + u64(12),
            size = u64(20);
          need(
            start <= bytes.length && size > 0 && size <= bytes.length - start,
          );
          need(u32(28) === crc32(bytes.subarray(start, start + size)));
        } else if (kind === "RAR") {
          let p = bytes[6] === 1 ? 8 : 7,
            main = false,
            ended = false,
            count = 0;
          const rar5 = bytes[6] === 1;
          while (p < bytes.length) {
            throwIfStopped();
            sessionToken();
            need(++count <= CONFIG.MAX_ZIP_ENTRIES);
            if (rar5) {
              const start = p,
                expectedCRC = u32(p);
              p += 4;
              let limit = bytes.length;
              const vint = () => {
                let value = 0,
                  scale = 1;
                for (let i = 0; i < 8; i++) {
                  need(p < limit);
                  const byte = bytes[p++]!;
                  value += (byte & 127) * scale;
                  need(Number.isSafeInteger(value));
                  if (!(byte & 128)) return value;
                  scale *= 128;
                }
                fail("RAR vint ölçüsü dəstəklənmir.");
              };
              const size = vint(),
                end = p + size;
              need(size <= 2 * 1024 * 1024 && end <= bytes.length);
              limit = end;
              const type = vint(),
                flags = vint();
              const extra = flags & 1 ? vint() : 0;
              const data = flags & 2 ? vint() : 0;
              need(
                p + extra <= end &&
                  data <= bytes.length - end &&
                  !(flags & 0x18),
              );
              need(expectedCRC === crc32(bytes.subarray(start + 4, end)));
              if (type === 1) {
                need(!main && !(vint() & 3));
                main = true;
              } else if (type === 4)
                fail("Şifrələnmiş RAR başlığı yoxlanıla bilmir.");
              else {
                need(main);
                if (type === 5) {
                  need(!(vint() & 1) && data === 0);
                  ended = true;
                }
              }
              p = end + data;
            } else {
              const start = p,
                expectedCRC = u16(p),
                type = bytes[p + 2];
              const flags = u16(p + 3),
                size = u16(p + 5),
                end = p + size;
              need(size >= 7 && end <= bytes.length);
              need(
                (crc32(bytes.subarray(start + 2, end)) & 0xffff) ===
                  expectedCRC,
              );
              let data = flags & 0x8000 ? u32(p + 7) : 0;
              if (type === 0x73) {
                need(!main && size >= 13 && !(flags & 0x81));
                main = true;
              } else {
                need(main);
                if (type === 0x74) {
                  need(size >= 32 && !(flags & 7));
                  if (flags & 0x100) data += u32(p + 32) * 2 ** 32;
                }
                if (type === 0x7b) {
                  need(!(flags & 1));
                  ended = true;
                }
              }
              need(Number.isSafeInteger(data) && data <= bytes.length - end);
              p = end + data;
            }
            if (ended) break;
          }
          need(main && ended && p === bytes.length);
        }
        // These are structural/truncation checks, not image decoding, archive
        // payload decompression or Office semantic validation.
        return {
          valid: CONFIG.ALLOW_UNVERIFIED_BINARY_DOWNLOAD ? null : false,
          type: "BINARY",
          note:
            kind +
            ": struktur/sərhəd yoxlaması keçdi; dərin məzmun yoxlaması tətbiq edilməyib.",
        };
      }

      async function inspectRtf(blob: Blob): Promise<Engine.FileVerification> {
        if (blob.size > CONFIG.MAX_JSON_SIZE_BYTES)
          fail("RTF struktur yoxlama limitini keçir.");
        // RTF is a byte syntax: ANSI characters and binary spans are not UTF-8.
        // A single-byte decoder preserves offsets without changing saved bytes.
        const data = new TextDecoder("windows-1252").decode(
          await blob.arrayBuffer(),
        );
        const invalid = () =>
          fail(
            "RTF faylı natamamdır və ya qrup/escape/binary strukturu düzgün deyil.",
          );
        if (!/^\s*\{\\rtf[1-9]\d*(?=[\\\s{}])/.test(data)) invalid();
        let depth = 0;
        let closed = false;
        for (let p = data.indexOf("{"); p < data.length; ) {
          const character = data[p++]!;
          if (character === "{") depth++;
          else if (character === "}") {
            if (--depth < 0) invalid();
            if (depth === 0) {
              if (!/^[\x00\t\r\n ]*$/.test(data.slice(p))) invalid();
              closed = true;
              break;
            }
          } else if (character === "\\") {
            if (p >= data.length) invalid();
            if (data[p] === "'") {
              if (!/^[0-9a-f]{2}$/i.test(data.slice(p + 1, p + 3))) invalid();
              p += 3;
            } else if (/[a-z]/i.test(data[p]!)) {
              const start = p;
              while (p < data.length && /[a-z]/i.test(data[p]!)) p++;
              const word = data.slice(start, p);
              if (word.length > 32) invalid();
              const numberStart = p;
              if (data[p] === "-") p++;
              while (p < data.length && /[0-9]/.test(data[p]!)) p++;
              const parameter = data.slice(numberStart, p);
              if (data[p] === " ") p++;
              if (word === "bin") {
                const count = Number(parameter);
                if (
                  !/^\d+$/.test(parameter) ||
                  !Number.isSafeInteger(count) ||
                  count > data.length - p
                )
                  invalid();
                p += count;
              }
            } else p++; // Escaped braces/backslashes and other control symbols.
          }
        }
        if (!closed || depth !== 0) invalid();
        return {
          valid: CONFIG.ALLOW_UNVERIFIED_BINARY_DOWNLOAD ? null : false,
          type: "RTF",
          note: "RTF qrup, escape və binary sərhədləri yoxlanılıb; sənəd renderi və daxil edilmiş obyektlər yoxlanılmayıb.",
        };
      }

      async function inspectFile(
        blob: Blob,
        fileName: string,
        relatedNames: readonly string[] = [],
        relatedContentTypes: readonly string[] = [],
        documents = attachmentDocumentKinds([]),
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

        // Classification uses the full source name, before download-name truncation.
        const expectedNames = [fileName, ...relatedNames].map((name) =>
          name.trim().replace(/[.\s]+$/, ""),
        );
        // S01864 AttachmentFileFullDto supplies its own contentType. Combine
        // every alias with the HTTP type instead of allowing a generic alias
        // to hide the stronger declaration on another row for this fileId.
        const mimeTypes = [blob.type, ...relatedContentTypes].map((value) =>
          value.split(";", 1)[0]!.trim().toLowerCase(),
        );
        const expectsBdoc =
          expectedNames.some((name) => /\.(adoc|bdoc)$/i.test(name)) ||
          mimeTypes.includes("application/vnd.bdoc-1.0");
        const expectsPdf =
          expectedNames.some((name) => /\.pdf$/i.test(name)) ||
          mimeTypes.includes("application/pdf");
        const expectsZip =
          expectedNames.some((name) =>
            /\.(?:zip|docx|docm|dotx|dotm|xlsx|xlsm|xltx|xltm|xlsb|pptx|pptm|ppsx|ppsm|odt|ods|odp|ott|ots|otp|epub)$/i.test(
              name,
            ),
          ) ||
          mimeTypes.includes("application/zip") ||
          mimeTypes.includes("application/x-zip-compressed") ||
          mimeTypes.some((type) =>
            /^application\/(?:vnd\.openxmlformats-officedocument\.|vnd\.oasis\.opendocument\.|vnd\.ms-(?:word|excel|powerpoint)\..*macroenabled|epub\+zip$)/.test(
              type,
            ),
          );

        const expectsRtf =
          expectedNames.some((name) => /\.rtf$/i.test(name)) ||
          mimeTypes.some((type) =>
            /^(?:application\/(?:x-)?rtf|text\/rtf)$/.test(type),
          );
        const expectsBinaryFormat =
          expectsBdoc || expectsPdf || expectsZip || expectsRtf;
        const firstBytes = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
        const binaryPrefix =
          /^(?:%PDF-|PK[\x03\x05\x07]|Rar!|7z\xbc\xaf|\x89PNG|\xff\xd8\xff|GIF8|II[\x2a\x2b]\x00|MM\x00[\x2a\x2b]|\xd0\xcf\x11\xe0)/.test(
            String.fromCharCode(...firstBytes),
          );
        const encoding = attachmentTextEncoding(firstBytes, [
          blob.type,
          ...relatedContentTypes,
        ]);
        const prefix = await attachmentTextPrefix(blob, encoding);
        const rtfDocument =
          /^\{\\rtf[1-9]\d*(?=[\\\s{}])/.test(prefix) &&
          !documents.json &&
          !documents.xml &&
          !documents.html &&
          !documents.text;
        let isHtml =
          /^(?:<!doctype\s+html\b|<(?:html|head|body|title|meta|link|style|script|div|span|p|h[1-6]|table|thead|tbody|tr|td|th|section|article|main|header|footer|form|input|button|a|img|ul|ol|li|pre|br|hr|b|strong|em|iframe|frameset|center|font|small|big|i|u|s|label|select|textarea|fieldset|legend|dl|dt|dd|blockquote|address|nav|aside|figure|details|summary)(?=[\s/>]))/i.test(
            prefix,
          ) ||
          (documents.html && /<[a-z][\w:-]*(?=[\s/>])/i.test(prefix));

        let text: string | undefined;
        const looksStructured = /^[<{[]/.test(prefix);
        if (
          !rtfDocument &&
          (documents.html ||
            documents.xml ||
            documents.json ||
            documents.text ||
            (/^text\//i.test(blob.type) && !binaryPrefix) ||
            looksStructured)
        ) {
          if (blob.size > CONFIG.MAX_JSON_SIZE_BYTES)
            return {
              valid: false,
              type: "TEXT",
              error: `Strukturlaşdırılmış mətn ${CONFIG.MAX_JSON_SIZE_BYTES} baytlıq yoxlama limitini keçir.`,
            };
          try {
            text = new TextDecoder(encoding, { fatal: true }).decode(
              await blob.arrayBuffer(),
            );
          } catch {
            return {
              valid: false,
              type: "TEXT",
              error: "Mətn qoşmasının kodlaması düzgün deyil.",
            };
          }
          if (documents.html && /<[a-z][\w:-]*(?=[\s/>])/i.test(text))
            isHtml = true;
          const error = textResponseError(
            text,
            documents.html || (documents.officeHtml && isHtml),
          );
          if (error) return { valid: false, type: "API_ERROR", error };
        }
        // A generic binary MIME is also used by proxies for small plain errors.
        // Match the entire body, never a phrase embedded in a real document.
        if (
          !text &&
          !binaryPrefix &&
          !rtfDocument &&
          blob.size <= CONFIG.MAX_JSON_SIZE_BYTES
        ) {
          let plain: string | undefined;
          try {
            plain = new TextDecoder(encoding, { fatal: true }).decode(
              await blob.arrayBuffer(),
            );
          } catch {
            // Unknown binary formats need not be decodable as text.
          }
          const error = plain === undefined ? null : textResponseError(plain);
          if (error) return { valid: false, type: "API_ERROR", error };
        }

        const binarySignatures: {
          kind: string;
          names: RegExp;
          types: string[];
          signatures: number[][];
        }[] = [
          {
            kind: "PNG",
            names: /\.(?:png)$/i,
            types: ["image/png"],
            signatures: [[137, 80, 78, 71, 13, 10, 26, 10]],
          },
          {
            kind: "JPEG",
            names: /\.(?:jpe?g)$/i,
            types: ["image/jpeg"],
            signatures: [[255, 216, 255]],
          },
          {
            kind: "GIF",
            names: /\.gif$/i,
            types: ["image/gif"],
            signatures: [
              [71, 73, 70, 56, 55, 97],
              [71, 73, 70, 56, 57, 97],
            ],
          },
          {
            kind: "TIFF",
            names: /\.tiff?$/i,
            types: ["image/tiff"],
            signatures: [
              [73, 73, 42, 0],
              [77, 77, 0, 42],
              [73, 73, 43, 0],
              [77, 77, 0, 43],
            ],
          },
          {
            kind: "RAR",
            names: /\.rar$/i,
            types: ["application/vnd.rar", "application/x-rar-compressed"],
            signatures: [
              [82, 97, 114, 33, 26, 7, 0],
              [82, 97, 114, 33, 26, 7, 1, 0],
            ],
          },
          {
            kind: "7Z",
            names: /\.7z$/i,
            types: ["application/x-7z-compressed"],
            signatures: [[55, 122, 188, 175, 39, 28]],
          },
        ];
        let binaryKind: string | undefined;
        for (const format of binarySignatures) {
          const matches = format.signatures.some((signature) =>
            signature.every((byte, index) => firstBytes[index] === byte),
          );
          if (matches) binaryKind = format.kind;
          if (
            (expectedNames.some((name) => format.names.test(name)) ||
              mimeTypes.some((type) => format.types.includes(type))) &&
            !matches
          )
            return {
              valid: false,
              type: "BINARY",
              error: "Faylın format imzası adı/MIME ilə uyğun deyil.",
            };
        }

        const legacyOffice =
          expectedNames.some((name) => /\.(?:doc|xls|msg)$/i.test(name)) ||
          mimeTypes.some((type) =>
            [
              "application/msword",
              "application/vnd.ms-excel",
              "application/vnd.ms-outlook",
            ].includes(type),
          );
        const compoundOffice = [208, 207, 17, 224, 161, 177, 26, 225].every(
          (byte, i) => firstBytes[i] === byte,
        );
        if (compoundOffice) binaryKind = "CFB";
        // Namespace declarations can occur after a long root attribute. Use
        // the fully decoded, size-bounded text, not the sniffing prefix. Word
        // HTML also declares the word namespace: its void tags/entities must
        // stay on the HTML path instead of being parsed as XML.
        const officeXml =
          !!text &&
          !isHtml &&
          /urn:schemas-microsoft-com:office:(?:spreadsheet|word)\b/i.test(text);
        if (
          legacyOffice &&
          !compoundOffice &&
          !isHtml &&
          !/^\{\\rtf\d/i.test(prefix) &&
          !officeXml
        )
          return {
            valid: false,
            type: "BINARY",
            error: "Word/Excel/MSG qoşmasının format imzası tapılmadı.",
          };

        if (rtfDocument || expectsRtf) {
          if (!rtfDocument || expectsBdoc || expectsPdf || expectsZip)
            return {
              valid: false,
              type: "RTF",
              error:
                "RTF qoşmasının məzmunu və ya format məlumatları uyğun deyil.",
            };
          return inspectRtf(blob);
        }

        // Only independently fetched attachment metadata grants a text-file
        // exception. HTTP MIME and Content-Disposition alone cannot grant it.
        if (documents.json) {
          if (
            expectsBinaryFormat ||
            documents.html ||
            documents.xml ||
            documents.officeHtml ||
            isHtml
          )
            return {
              valid: false,
              type: "JSON",
              error:
                "JSON qoşmasının məzmunu və ya format məlumatları uyğun deyil.",
            };
          if (blob.size > CONFIG.MAX_JSON_SIZE_BYTES)
            return {
              valid: false,
              type: "JSON",
              error: `JSON qoşması ${CONFIG.MAX_JSON_SIZE_BYTES} baytlıq sintaksis yoxlama limitini keçir.`,
            };
          try {
            JSON.parse(text!);
          } catch {
            return {
              valid: false,
              type: "JSON",
              error: "JSON qoşmasının kodlaması və ya sintaksisi düzgün deyil.",
            };
          }
          // A document may legitimately contain "error" or duplicate keys.
          // Portal control responses still use the stricter parsePortalJson.
          return {
            valid: true,
            type: "JSON",
            note: "JSON sintaksisi yoxlanılıb; sənədin baytları dəyişdirilmədən saxlanılır.",
          };
        }

        if (documents.xml || officeXml) {
          if (expectsBinaryFormat)
            return {
              valid: false,
              type: "XML",
              error: "XML qoşmasının format məlumatları uyğun deyil.",
            };
          // Never resolve a document-supplied entity or external DTD. Standard
          // XHTML DOCTYPE declarations without an internal subset remain valid.
          if (/<!ENTITY\b|<!DOCTYPE[^>]*\[/i.test(text!))
            return {
              valid: false,
              type: "XML",
              error: "XML entity/DTD daxili tərifləri dəstəklənmir.",
            };
          const xml = new DOMParser().parseFromString(text!, "application/xml");
          if (
            !xml.documentElement ||
            xml.getElementsByTagName("parsererror").length
          )
            return {
              valid: false,
              type: "XML",
              error: "XML qoşmasının sintaksisi düzgün deyil.",
            };
          if (
            isHtmlContentType(blob.type) &&
            xml.documentElement.namespaceURI !== "http://www.w3.org/1999/xhtml"
          )
            return {
              valid: false,
              type: "XML",
              error: "XML qoşmasının format məlumatları uyğun deyil.",
            };
          return {
            valid: true,
            type: "XML",
            note: "XML sintaksisi yoxlanılıb; sxem və sənədin mənası yoxlanılmayıb.",
          };
        }

        if (isHtml) {
          const declaredHtml =
            documents.html ||
            documents.text ||
            (documents.xml &&
              (!isHtmlContentType(blob.type) ||
                /\bxmlns\s*=\s*["']http:\/\/www\.w3\.org\/1999\/xhtml["']/i.test(
                  text!,
                ))) ||
            (documents.officeHtml &&
              /urn:schemas-microsoft-com:office:(?:office|word|excel)\b/i.test(
                text!,
              ));
          if (expectsBinaryFormat || !declaredHtml)
            return {
              valid: false,
              type: "HTML",
              error:
                "Fayl əvəzinə HTML səhifəsi alındı və ya qoşmanın format məlumatları uyğun deyil.",
            };
          return {
            valid: CONFIG.ALLOW_UNVERIFIED_BINARY_DOWNLOAD ? null : false,
            type: documents.text
              ? "TEXT"
              : documents.xml && !documents.html
                ? "XML"
                : "HTML",
            note: "Qoşma metadatasına uyğun mətn sənədi icra edilmədən saxlanılır. Dərin format yoxlaması tətbiq edilməyib.",
          };
        }
        if (documents.html)
          return {
            valid: false,
            type: "HTML",
            error:
              "HTML qoşmasının məzmunu və ya format məlumatları uyğun deyil.",
          };

        if (
          (!documents.text || expectsBinaryFormat) &&
          /^[{[]/.test(prefix) &&
          blob.size <= CONFIG.MAX_JSON_SIZE_BYTES
        ) {
          let data: unknown;
          let text = "";
          try {
            text = new TextDecoder(encoding, { fatal: true }).decode(
              await blob.arrayBuffer(),
            );
            data = JSON.parse(text);
          } catch {
            // Ordinary binary/text starting with a brace is still supported.
          }
          if (data !== undefined) data = parsePortalJson(text, "Fayl");
          const errors = Array.isArray(data) ? data : [data];
          if (errors.some(hasApiError))
            return {
              valid: false,
              type: "API_ERROR",
              error: "Fayl əvəzinə serverin JSON xəta cavabı alındı.",
            };
        }
        const expectedName = expectsBdoc ? "document.bdoc" : expectedNames[0]!;
        const inspectDeclaredZip = async () => {
          const archive = await inspectZip(blob, expectedName);
          if (archive.valid !== true) return archive;
          const entries = new Set(archive.entries?.map((entry) => entry.name));
          const requirements: [RegExp, RegExp, string[]][] = [
            [
              /\.(?:docx|docm|dotx|dotm)$/i,
              /(?:wordprocessingml|vnd\.ms-word\.)/,
              ["[Content_Types].xml", "_rels/.rels", "word/document.xml"],
            ],
            [
              /\.(?:xlsx|xlsm|xltx|xltm)$/i,
              /(?:spreadsheetml|vnd\.ms-excel\.(?!sheet\.binary))/,
              ["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml"],
            ],
            [
              /\.xlsb$/i,
              /vnd\.ms-excel\.sheet\.binary/,
              ["[Content_Types].xml", "_rels/.rels", "xl/workbook.bin"],
            ],
            [
              /\.(?:pptx|pptm|ppsx|ppsm)$/i,
              /(?:presentationml|vnd\.ms-powerpoint\.)/,
              ["[Content_Types].xml", "_rels/.rels", "ppt/presentation.xml"],
            ],
            [
              /\.(?:odt|ods|odp|ott|ots|otp)$/i,
              /vnd\.oasis\.opendocument\./,
              ["mimetype", "META-INF/manifest.xml", "content.xml"],
            ],
            [
              /\.epub$/i,
              /application\/epub\+zip/,
              ["mimetype", "META-INF/container.xml"],
            ],
          ];
          for (const [name, mime, required] of requirements)
            if (
              (expectedNames.some((value) => name.test(value)) ||
                mimeTypes.some((value) => mime.test(value))) &&
              (archive.type !== "ZIP" ||
                required.some((part) => !entries.has(part)))
            )
              return {
                valid: false,
                type: "ZIP",
                error:
                  "Office/OpenDocument/EPUB paketinin tələb olunan hissələri yoxdur.",
              };
          return archive;
        };
        // "PK" alone also occurs in ordinary text/CSV. Require a complete ZIP
        // record signature; declared ZIP/BDOC names still enforce verification.
        const isZip =
          firstBytes[0] === 0x50 &&
          firstBytes[1] === 0x4b &&
          ((firstBytes[2] === 3 && firstBytes[3] === 4) ||
            (firstBytes[2] === 5 && firstBytes[3] === 6) ||
            (firstBytes[2] === 7 && firstBytes[3] === 8));

        // Every supplied name and the HTTP MIME type may require a stronger
        // check. A generic metadata alias must not hide a PDF or signed file.
        if (expectsBdoc || expectsZip) {
          if (!isZip)
            return {
              valid: false,
              type: expectsBdoc ? "BDOC" : "ZIP",
              error: "Arxiv faylında ZIP imzası tapılmadı.",
            };
          const archive = await inspectDeclaredZip();
          if (!expectsPdf || archive.type === "BDOC") return archive;
          return {
            valid: false,
            type: "PDF",
            error: "PDF adı və ya Content-Type altında adi ZIP qəbul edilmir.",
          };
        }

        if (expectsPdf) {
          if (isZip) {
            const archive = await inspectZip(blob, expectedName);
            if (archive.type === "BDOC") return archive;
            return {
              valid: false,
              type: "PDF",
              error:
                "PDF imzası düzgün deyil; PDF adı altında yalnız kriptoqrafik təsdiqlənmiş BDOC konteyneri qəbul edilir.",
            };
          }
          return inspectPdf(blob);
        }

        if (isZip) return inspectZip(blob, expectedName);

        if (new TextDecoder().decode(firstBytes.slice(0, 5)) === "%PDF-") {
          return inspectPdf(blob);
        }

        if (binaryKind) return inspectBinaryStructure(blob, binaryKind);

        return {
          valid: CONFIG.ALLOW_UNVERIFIED_BINARY_DOWNLOAD ? null : false,
          type: "BINARY",
          note: "Fayl boş deyil; format üzrə dərin yoxlama tətbiq edilməyib.",
        };
      }

      // ------------------------------------------------------------
      // 10. FILE NAMES AND DOWNLOAD
      // ------------------------------------------------------------

      function getDispositionFileNames(header: string | null): {
        preferred: string | null;
        names: string[];
      } {
        const names = new Map<string, string>();
        let remaining = header?.slice(header.indexOf(";") + 1) ?? "";
        if (!header?.includes(";")) remaining = "";
        while (remaining.trim()) {
          const parameter = /^\s*([!#$%&'*+.^_`|~0-9A-Za-z-]+)\s*=\s*/.exec(
            remaining,
          );
          if (!parameter) fail("Content-Disposition parametri düzgün deyil.");
          const key = parameter[1]!.toLowerCase();
          remaining = remaining.slice(parameter[0].length);
          let value: string;
          if (remaining.startsWith('"')) {
            const quoted = /^"((?:[^"\\]|\\.)*)"\s*(?:;|$)/.exec(remaining);
            if (!quoted)
              fail("Content-Disposition dırnaq işarələri düzgün deyil.");
            value = quoted[1]!.replace(/\\(.)/g, "$1");
            remaining = remaining.slice(quoted[0].length);
          } else {
            const end = remaining.indexOf(";");
            value = (end < 0 ? remaining : remaining.slice(0, end)).trim();
            remaining = end < 0 ? "" : remaining.slice(end + 1);
          }
          if (key !== "filename" && key !== "filename*") continue;
          if (names.has(key)) fail("Content-Disposition fayl adı təkrarlanır.");
          if (key === "filename*") {
            const extended = /^([^']+)'[A-Za-z0-9-]*'(.*)$/.exec(value);
            if (!extended)
              fail("Content-Disposition kodlanmış fayl adı düzgün deyil.");
            const charset = extended[1]!.toLowerCase();
            const encoded = extended[2]!;
            // Decode bytes strictly. An undecodable stronger name must never
            // disappear behind a generic fallback filename.
            if (!/^(?:[!#$&+.^_`|~0-9A-Za-z-]|%[0-9A-Fa-f]{2})*$/.test(encoded))
              fail("Content-Disposition fayl adının kodlanması düzgün deyil.");
            try {
              if (charset === "utf-8") value = decodeURIComponent(encoded);
              else if (charset === "iso-8859-1")
                value = encoded.replace(
                  /%([0-9a-f]{2})/gi,
                  (_match, byte: string) =>
                    String.fromCharCode(Number.parseInt(byte, 16)),
                );
              else
                fail("Content-Disposition fayl adının charset-i dəstəklənmir.");
            } catch {
              fail("Content-Disposition fayl adının baytları düzgün deyil.");
            }
          }
          if (!value.trim() || /[\u0000-\u001F\u007F]/.test(value))
            fail("Content-Disposition fayl adı düzgün deyil.");
          names.set(key, value);
        }
        return {
          preferred: names.get("filename*") ?? names.get("filename") ?? null,
          names: [...names.values()],
        };
      }

      function sanitizeFileName(value: unknown) {
        let name =
          String(value || "document.bin")
            .replace(/[\\/:*?"<>|\u0000-\u001F\u007F]/g, "_")
            .trim()
            .replace(/^\.+|[.\s]+$/g, "") || "document.bin";
        // Windows reserves device basenames even with a normal extension.
        if (
          /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\s*\.|$)/i.test(name)
        )
          name = "_" + name;
        // Bound UTF-8 bytes as well as UTF-16 length for all download hosts.
        // Iterate code points so truncation never leaves a lone surrogate.
        const encoder = new TextEncoder();
        if (encoder.encode(name).length <= 240) return name;
        const suffix = /\.[^.]{1,32}$/.exec(name)?.[0] ?? "";
        const extension = encoder.encode(suffix).length <= 128 ? suffix : "";
        const budget = 240 - encoder.encode(extension).length;
        let base = "";
        let size = 0;
        for (const character of name.slice(0, name.length - extension.length)) {
          const bytes = encoder.encode(character).length;
          if (size + bytes > budget) break;
          base += character;
          size += bytes;
        }
        return base + extension;
      }

      async function downloadBridge(
        request: Record<string, unknown>,
        timeoutMs: number,
      ): Promise<Record<string, unknown>> {
        const id = crypto.randomUUID();
        let listener: ((event: MessageEvent<unknown>) => void) | undefined;
        const reply = new Promise<Record<string, unknown>>(
          (resolve, reject) => {
            listener = (event) => {
              if (
                event.source !== window ||
                event.origin !== location.origin ||
                !event.data ||
                typeof event.data !== "object"
              )
                return;
              const envelope = event.data as Record<string, unknown>;
              if (
                envelope.channel !== "avis-download-reply" ||
                envelope.id !== id
              )
                return;
              const reply = envelope.reply;
              const parsed =
                reply && typeof reply === "object" && !Array.isArray(reply)
                  ? (reply as Record<string, unknown>)
                  : null;
              const replyKeys = parsed ? Object.keys(parsed) : [];
              if (
                !parsed ||
                (parsed.ok !== true && parsed.ok !== false) ||
                (parsed.ok === true &&
                  (replyKeys.length !== 2 || !replyKeys.includes("data"))) ||
                (parsed.ok === false &&
                  (replyKeys.length !== 2 ||
                    !replyKeys.includes("error") ||
                    typeof parsed.error !== "string"))
              ) {
                reject(new Error("Brauzer endirmə cavabını tanımadı."));
                return;
              }
              if (parsed.ok === true) {
                if (
                  !parsed.data ||
                  typeof parsed.data !== "object" ||
                  Array.isArray(parsed.data)
                ) {
                  reject(new Error("Brauzer endirmə məlumatını tanımadı."));
                  return;
                }
                resolve(parsed.data as Record<string, unknown>);
              } else reject(new Error(parsed.error as string));
            };
            window.addEventListener("message", listener);
            window.postMessage(
              { channel: "avis-download-request", id, request },
              location.origin,
            );
          },
        );
        try {
          return await timed(reply, timeoutMs, "Endirmə təsdiqi", () => {});
        } finally {
          if (listener) window.removeEventListener("message", listener);
        }
      }

      async function triggerDownload(
        blob: Blob,
        fileName: string,
      ): Promise<{ id: number; fileName: string }> {
        throwIfStopped();
        sessionToken();
        // Verification/reporting retain the server MIME. For the save itself,
        // use an opaque Blob so Chromium preserves the checked filename: a
        // legitimate Excel HTML export otherwise becomes .htm instead of .xls.
        const url = URL.createObjectURL(
          blob.slice(0, blob.size, "application/octet-stream"),
        );

        let ticket: string | undefined;
        let finished = false;
        try {
          const prepared = await downloadBridge(
            { type: "download/start", url, fileName, expectedSize: blob.size },
            15_000,
          );
          if (typeof prepared.ticket !== "string")
            fail("Endirmə müşahidəsi başladılmadı.");
          ticket = prepared.ticket;
          const completed = await downloadBridge(
            { type: "download/wait", ticket },
            125_000,
          );
          if (
            typeof completed.id !== "number" ||
            typeof completed.fileName !== "string"
          )
            fail("Endirmənin tamamlanması təsdiqlənmədi.");
          ticket = undefined;
          finished = true;
          return { id: completed.id, fileName: completed.fileName };
        } finally {
          URL.revokeObjectURL(url);
          if (!finished)
            void downloadBridge(
              ticket
                ? { type: "download/cancel", ticket }
                : { type: "download/cancel-url", url },
              5_000,
            ).catch(() => {});
        }
      }

      // ------------------------------------------------------------
      // 11. ALL-TYPE TASK PROCESSING
      // ------------------------------------------------------------

      function adminReviewIsRead(
        context: Pick<
          Engine.AdminDocReviewContext,
          "taskStatus" | "lastActionCode"
        >,
      ): boolean {
        return (
          context.taskStatus === "READ" ||
          context.lastActionCode === "ADMIN_DOC_REVIEW_READ" ||
          context.lastActionCode === "READ"
        );
      }

      async function ensureAdminDocReviewContext(
        task: Engine.DiscoveredTask,
        forceRefresh = false,
        includeActions = true,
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

        if (!isPortalId(taskNumber)) {
          fail(
            "AdminDocReview Task Management cavabında task.taskNumber tapılmadı.",
          );
        }
        validateTaskIdentity(task, taskManagement, String(taskNumber));
        if (
          task.taskNumber !== undefined &&
          task.taskNumber !== String(taskNumber)
        )
          fail(
            "AdminDocReview taskNumber emal zamanı dəyişdi; əməliyyat göndərilmədi.",
          );

        // This is the exact Actions route observed when the AdminDocReview
        // screen opens. reviewComplete is the portal's ADMIN_DOC_REVIEW_READ
        // action; sendForReaders is a different action and is never invoked.
        const lastAction = taskData!.lastAction || {};
        const alreadyRead = adminReviewIsRead({
          taskStatus: taskData!.status ?? null,
          lastActionCode: lastAction.code ?? null,
        });
        const actions =
          includeActions && !alreadyRead
            ? await apiJson<Engine.ReviewActions>(
                "/api/order/public/v1/tasks/adminDocReview/" +
                  encodeURIComponent(taskNumber) +
                  "/actions",
                "AdminDocReview Actions",
              )
            : null;
        if (actions) {
          validateTaskIdentity(
            task,
            actions,
            String(taskNumber),
            "AdminDocReview Actions",
          );
          assertTaskNotInProgress(task, actions);
        }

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
          AdminDocReview:
            "/api/order/public/v1/tasks/exec/review/" + taskNumber,
          ExamineDoc:
            "/api/karg/public/v1/incoming/tasks/exec/" +
            taskId +
            "/readTaskInfo",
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

          if (
            response.status === 200 &&
            !response.headers.has("content-range")
          ) {
            const contentType = response.headers.get("content-type") || "";
            if (!isJsonContentType(contentType)) {
              await inspectUnexpectedPortalBody(response);
              failures.push(path + " — JSON deyil: " + contentType);
              continue;
            }

            const data = parsePortalJson(
              await responseText(response, `${label} [${path}]`),
              `${label} [${path}]`,
            ) as T;
            if (
              !attachmentResponseError(data) &&
              !hasApiError(data) &&
              (!validator || validator(data))
            ) {
              return { data, path, status: response.status };
            }

            failures.push(path + " — cavab formatı uyğun deyil");
            continue;
          }

          void response.body?.cancel().catch(() => {});
          failures.push(path + " — HTTP " + response.status);
          if ([401, 403].includes(response.status)) break;
        }

        throw new Error(label + ": " + failures.join(" | "));
      }

      async function getTaskInfoAny(
        task: Engine.DiscoveredTask,
      ): Promise<Engine.ApiCandidate<Engine.TaskInfo>> {
        if (task.taskType === "AdminDocReview") {
          // The review DTO has no task status in the captured ORDER replies.
          // Refresh Task Management as well so a busy task or changed identity
          // cannot keep using its preflight context at later decision points.
          const context = await ensureAdminDocReviewContext(task, true, false);
          if (
            adminReviewIsRead(context) ||
            context.taskStatus === "IN_PROGRESS"
          ) {
            return {
              data: {
                isRead: adminReviewIsRead(context),
                taskNumber: context.taskNumber,
                adminDocReviewContext: context,
              },
              path:
                "/api/task-management/public/v1/task/" +
                encodeURIComponent(task.taskId),
              status: 200,
            };
          }
          const result = await apiJsonFromCandidates<Engine.TaskInfo>(
            taskInfoPaths(task),
            "AdminDocReview Review Status",
            (data) => isTaskInfo(data, false),
          );
          validateTaskIdentity(task, result.data, context.taskNumber);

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
            isRead:
              result.data.familiarized === true ||
              result.data.isRead === true ||
              adminReviewIsRead(context),
          };

          return result;
        }

        const result = await apiJsonFromCandidates<Engine.TaskInfo>(
          taskInfoPaths(task),
          "Task Info",
          (data) => isTaskInfo(data, true),
        );
        validateTaskIdentity(task, result.data);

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

      function isTaskInfo(data: unknown, requireRead: boolean): boolean {
        if (!data || typeof data !== "object" || Array.isArray(data))
          return false;
        const info = data as Record<string, unknown>;
        for (const flag of [
          "downloaded",
          "isDownloaded",
          "isRead",
          "familiarized",
        ])
          if (info[flag] !== undefined && typeof info[flag] !== "boolean")
            return false;
        if (
          typeof info.downloaded !== "boolean" &&
          typeof info.isDownloaded !== "boolean"
        )
          return false;
        if (
          info.downloaded !== undefined &&
          info.isDownloaded !== undefined &&
          info.downloaded !== info.isDownloaded
        )
          return false;
        if (
          !requireRead &&
          info.familiarized !== undefined &&
          info.isRead !== undefined &&
          info.familiarized !== info.isRead
        )
          return false;
        return !requireRead || typeof info.isRead === "boolean";
      }

      function validateTaskIdentity(
        task: Engine.DiscoveredTask,
        data: Engine.PortalResourceIdentity,
        taskNumber = task.taskNumber ?? task.taskId,
        label = "Task Info",
      ) {
        // Captured status DTOs identify the task and document. Check any
        // supplied identity on statuses, manifests, actions and mutations.
        if (!data || typeof data !== "object" || Array.isArray(data))
          fail(label + ": cavab obyekti düzgün deyil.");
        if (
          data.taskNumber != null &&
          (!isPortalId(data.taskNumber) ||
            String(data.taskNumber) !== taskNumber)
        )
          fail(label + " taskNumber seçilmiş tapşırıqla uyğun gəlmir.");
        if (data.task != null) {
          if (typeof data.task !== "object" || Array.isArray(data.task))
            fail(label + " task obyekti düzgün deyil.");
          for (const value of [data.task.status, data.task.type])
            if (value != null && typeof value !== "string")
              fail(label + " task status/type formatı düzgün deyil.");
          for (const value of [data.task.isNew, data.task.isErroneous])
            if (value != null && typeof value !== "boolean")
              fail(label + " task isNew/isErroneous formatı düzgün deyil.");
          const lastAction = data.task.lastAction;
          if (lastAction != null) {
            if (typeof lastAction !== "object" || Array.isArray(lastAction))
              fail(label + " task lastAction obyekti düzgün deyil.");
            if (lastAction.code != null && typeof lastAction.code !== "string")
              fail(label + " task lastAction.code formatı düzgün deyil.");
            if (
              lastAction.actionTs != null &&
              typeof lastAction.actionTs !== "string" &&
              !(
                typeof lastAction.actionTs === "number" &&
                Number.isFinite(lastAction.actionTs)
              )
            )
              fail(label + " task lastAction.actionTs formatı düzgün deyil.");
          }
          if (
            data.task.taskNumber != null &&
            (!isPortalId(data.task.taskNumber) ||
              String(data.task.taskNumber) !== taskNumber)
          )
            fail(label + " taskNumber seçilmiş tapşırıqla uyğun gəlmir.");
          if (data.task.type != null && data.task.type !== task.taskType)
            fail(label + " type seçilmiş tapşırıqla uyğun gəlmir.");
        }
        if (
          data.document != null &&
          (typeof data.document !== "object" || Array.isArray(data.document))
        )
          fail(label + " document obyekti düzgün deyil.");
        const categories: Record<string, string> = {
          AdminDocReview: "ORDER",
          ExamineDoc: "INCOMING",
          IntDocExamine: "INTERNAL",
          OutDocExamine: "OUTGOING",
        };
        if (
          data.document?.category != null &&
          data.document.category !== categories[task.taskType]
        )
          fail(
            label + " document.category seçilmiş sənəd növü ilə uyğun gəlmir.",
          );
        for (const number of [
          data.registerNumber,
          data.document?.documentNumber,
          data.document?.registerNumber,
        ])
          if (
            number != null &&
            (!isPortalId(number) || String(number) !== task.documentId)
          )
            fail(label + " sənəd nömrəsi seçilmiş sənədlə uyğun gəlmir.");
      }

      function isPortalId(value: unknown): value is Engine.PortalId {
        return (
          (typeof value === "string" &&
            value.trim().length > 0 &&
            value === value.trim() &&
            value !== "." &&
            value !== ".." &&
            !/[\u0000-\u001F\u007F]/.test(value)) ||
          (typeof value === "number" &&
            Number.isSafeInteger(value) &&
            value >= 0)
        );
      }

      async function getTaskInfoOptional(
        task: Engine.DiscoveredTask,
        confirmingRead = false,
      ): Promise<Engine.OptionalTaskInfo> {
        // Status is required for every supported type. Fail closed on HTTP,
        // authentication and response-format errors.
        throwIfStopped();
        const info = await getTaskInfoAny(task);
        if (!confirmingRead) assertTaskNotInProgress(task, info.data);
        return info;
      }

      function assertTaskNotInProgress(
        task: Engine.DiscoveredTask,
        info: Engine.TaskInfo,
      ): void {
        if (taskInProgress(info)) {
          const error = new Error(
            task.taskType +
              ": tapşırıq serverdə emal olunur (IN_PROGRESS); yeni endirmə və oxunma əməliyyatı dayandırıldı.",
          );
          error.name = "AvisTaskInProgressError";
          throw error;
        }
      }

      function taskInProgress(info: Engine.TaskInfo): boolean {
        return (
          info.task?.status === "IN_PROGRESS" ||
          info.adminDocReviewContext?.taskStatus === "IN_PROGRESS"
        );
      }

      async function assertTaskAvailable(
        task: Engine.DiscoveredTask,
      ): Promise<void> {
        try {
          const latest = await getTaskInfoOptional(task);
          if (latest.data?.isRead === true)
            throw Object.assign(new Error("Serverdə artıq oxunub."), {
              name: "AvisTaskAlreadyReadError",
              info: latest.data,
            });
        } catch (error) {
          if (
            ![
              "AvisStopError",
              "AvisSessionChangedError",
              "AvisTaskInProgressError",
              "AvisTaskAlreadyReadError",
            ].includes((error as Error).name)
          )
            (error as Error).name = "AvisTaskCheckError";
          throw error;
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
          if (last.data?.isRead === true) {
            return { confirmed: false, ...last, attempts: attempt + 1 };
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
        const deadline = Date.now() + CONFIG.SERVER_READ_TIMEOUT_MS;
        let attempts = 0;

        for (
          let attempt = 0;
          attempt < CONFIG.SERVER_READ_POLL_ATTEMPTS;
          attempt++
        ) {
          if (attempt > 0 && Date.now() >= deadline) break;
          // An already accepted mutation may be processed asynchronously.
          // Observe it without sending another mutation while it is busy.
          last = await getTaskInfoOptional(task, true);
          attempts = attempt + 1;

          if (last.data?.isRead === true) {
            return { confirmed: true, ...last, attempts };
          }

          const remaining = deadline - Date.now();
          if (remaining <= 0) break;
          if (attempt + 1 < CONFIG.SERVER_READ_POLL_ATTEMPTS) {
            await delay(
              Math.min(CONFIG.SERVER_STATUS_POLL_INTERVAL_MS, remaining),
            );
          }
        }

        return {
          confirmed: false,
          ...last,
          attempts,
        };
      }

      async function markAdminDocReviewMainAttachmentDownloaded(
        task: Engine.DiscoveredTask,
        attachments: readonly Engine.NormalizedAttachment[],
      ): Promise<Engine.DownloadMutation> {
        const context = await ensureAdminDocReviewContext(task);
        await assertAttachmentSnapshot(task, attachments);
        const path =
          "/api/order/public/v1/tasks/review/downloaded/" +
          encodeURIComponent(context.taskNumber);

        const response = await apiPut(
          path,
          undefined,
          "AdminDocReview main attachment downloaded təsdiqi",
          task,
        );

        return {
          method: "PUT",
          path,
          httpStatus: response.status,
        };
      }

      async function markAdminDocReviewRead(
        task: Engine.DiscoveredTask,
        attachments: readonly Engine.NormalizedAttachment[],
      ): Promise<Engine.ReadMutation | null> {
        throwIfStopped();
        const context = await ensureAdminDocReviewContext(task, true);
        assertTaskNotInProgress(task, { adminDocReviewContext: context });
        if (adminReviewIsRead(context)) return null;

        if (context.actions?.reviewComplete !== true) {
          fail(
            "AdminDocReview Actions cavabında reviewComplete=true deyil; " +
              "oxunma əməliyyatı göndərilmədi.",
          );
        }

        const latestStatus = await getTaskInfoOptional(task);
        if (latestStatus.data?.isRead === true) return null;
        if (latestStatus.data?.downloaded !== true)
          fail(
            "AdminDocReview son status downloaded=true təsdiqləmədi; complete göndərilmədi.",
          );
        await assertAttachmentSnapshot(task, attachments);

        const path =
          "/api/order/public/v1/tasks/review/complete/" +
          encodeURIComponent(context.taskNumber);

        // The portal's own ADMIN_DOC_REVIEW_READ handler sends
        // approvalRequestDto: { comment: "" }. This is not approval/signature.
        const response = await apiPut(
          path,
          { comment: "" },
          "AdminDocReview oxunmuş kimi qeyd etmə",
          task,
        );

        return {
          action: "ADMIN_DOC_REVIEW_READ",
          method: "PUT",
          path,
          httpStatus: response.status,
          accepted: true,
        };
      }

      async function confirmAdminRead(task: Engine.DiscoveredTask): Promise<{
        confirmed: boolean;
        context: Engine.AdminDocReviewContext;
        attempts: number;
      }> {
        const deadline = Date.now() + CONFIG.SERVER_READ_TIMEOUT_MS;
        let context = await ensureAdminDocReviewContext(task, true, false);
        let attempts = 0;
        for (
          let attempt = 1;
          attempt <= CONFIG.SERVER_READ_POLL_ATTEMPTS;
          attempt++
        ) {
          attempts = attempt;
          let confirmed = adminReviewIsRead(context);
          if (!confirmed) {
            // H00154/H00158 expose familiarized on the dedicated review DTO.
            // Completion can precede the task-management metadata update.
            const review = await apiJsonFromCandidates<Engine.TaskInfo>(
              taskInfoPaths(task),
              "AdminDocReview Read Confirmation",
              (data) => isTaskInfo(data, false),
            );
            validateTaskIdentity(task, review.data, context.taskNumber);
            confirmed =
              review.data.familiarized === true || review.data.isRead === true;
          }
          if (confirmed) return { confirmed: true, context, attempts };
          const remaining = deadline - Date.now();
          if (remaining <= 0) break;
          if (attempt < CONFIG.SERVER_READ_POLL_ATTEMPTS) {
            await delay(
              Math.min(CONFIG.SERVER_STATUS_POLL_INTERVAL_MS, remaining),
            );
            if (Date.now() >= deadline) break;
            throwIfStopped();
            context = await ensureAdminDocReviewContext(task, true, false);
          }
        }
        return {
          confirmed: false,
          context,
          attempts,
        };
      }

      function documentReadContract(task: Engine.DiscoveredTask) {
        const taskId = encodeURIComponent(task.taskId);
        switch (task.taskType) {
          case "ExamineDoc":
            return {
              enabled: CONFIG.MARK_EXAMINE_DOC_AS_READ,
              action: "EXAMINEDOC_MARK_AS_READ",
              path:
                "/api/karg/public/v1/incoming/tasks/exec/" +
                taskId +
                "/markAsRead",
              actionsPath:
                "/api/karg/public/v1/examineDoc/" + taskId + "/actions",
              actionKey: "examine",
            };
          case "IntDocExamine":
            return {
              enabled: CONFIG.MARK_INT_DOC_EXAMINE_AS_READ,
              action: "INTDOCEXAMINE_MARK_AS_READ",
              path:
                "/api/internal/public/v1/tasks/acquaintce/" +
                taskId +
                "/markAsRead",
              actionsPath:
                "/api/internal/public/v1/tasks/intDocExamine/" +
                taskId +
                "/actions",
              actionKey: "read",
            };
          case "OutDocExamine":
            return {
              enabled: CONFIG.MARK_OUT_DOC_EXAMINE_AS_READ,
              action: "OUTDOCEXAMINE_MARK_AS_READ",
              path:
                "/api/outgoing/public/v1/tasks/acquaintance/" +
                taskId +
                "/markAsRead",
              actionsPath:
                "/api/outgoing/public/v1/outDocExamine/" + taskId + "/actions",
              actionKey: "examine",
            };
          default:
            return fail(
              "Bu taskType üçün oxunma əməliyyatı yoxdur: " + task.taskType,
            );
        }
      }

      async function markDocumentRead(
        task: Engine.DiscoveredTask,
        attachments: readonly Engine.NormalizedAttachment[],
      ): Promise<Engine.ReadMutation> {
        const { path, action } = documentReadContract(task);
        await assertAttachmentSnapshot(task, attachments);

        // S01864/S01881/S01889 and their UI hooks send the DTO itself.
        // Outgoing H00019/H00453 also observe the actual {comment:""} body.
        const response = await apiPost(
          path,
          { comment: "" },
          task.taskType + " markAsRead",
          task,
        );

        return {
          action,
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
        if (!Array.isArray(result.data)) {
          validateTaskIdentity(
            task,
            result.data,
            undefined,
            "Attachment Files",
          );
          assertTaskNotInProgress(task, result.data);
        }

        const normalizedAttachments = attachments.map((file) => {
          if (!file || typeof file !== "object" || Array.isArray(file))
            fail("Qoşma obyekti düzgün deyil.");
          for (const id of [file.fileId, file.id])
            if (id != null && !isPortalId(id))
              fail("Qoşmanın fileId/id formatı düzgün deyil.");
          for (const text of [
            file.name,
            file.fileName,
            file.contentType,
            file.attachmentType,
            file.fileHash,
            file.origin,
          ])
            if (text != null && typeof text !== "string")
              fail("Qoşmanın adı/növü/contentType düzgün mətn deyil.");
          for (const flag of [
            file.confidential,
            file.isConfidential,
            file.main,
            file.asanImzaSign,
          ])
            if (flag != null && typeof flag !== "boolean")
              fail(
                "Qoşmanın confidential/isConfidential/main formatı düzgün deyil.",
              );
          const attachmentType = String(
            file?.attachmentType || "",
          ).toUpperCase();
          const adminDocReviewMain =
            task.taskType === "AdminDocReview" &&
            attachmentType === "MAIN_SIGN";

          return {
            ...file,
            attachmentType: attachmentType || null,
            name: file?.name ?? file?.fileName ?? null,
            confidential:
              file?.confidential === true || file?.isConfidential === true,
            // AdminDocReview's observed primary attachment is MAIN_SIGN.
            // Keep the ordinary main=true flag for the other task types.
            main:
              task.taskType === "AdminDocReview"
                ? adminDocReviewMain
                : file?.main === true,
          };
        });

        // Privacy belongs to the file ID, including every duplicate metadata row.
        // Main-first sorting must never let a public alias hide a private alias.
        const confidentialIds = new Set(
          normalizedAttachments
            .filter((file) => file.confidential)
            .map((file) => String(file.fileId ?? "")),
        );
        for (const file of normalizedAttachments)
          if (confidentialIds.has(String(file.fileId ?? "")))
            file.confidential = true;

        const hashes = new Map<string, string>();
        for (const file of normalizedAttachments) {
          if (file.fileId == null || !file.fileHash) continue;
          const id = String(file.fileId);
          if (hashes.has(id) && hashes.get(id) !== file.fileHash)
            fail("Eyni fileId üçün ziddiyyətli fileHash qaytarıldı.");
          hashes.set(id, file.fileHash);
        }

        return {
          ...result,
          data: {
            attachmentFiles: normalizedAttachments,
          },
        };
      }

      function attachmentSnapshot(
        attachments: readonly Engine.NormalizedAttachment[],
      ): string {
        // Order and exact duplicate rows do not change a logical attachment.
        // Hashes are opaque version identifiers; their algorithm is not guessed.
        return JSON.stringify(
          [
            ...new Set(
              attachments.map((file) =>
                JSON.stringify([
                  file.fileId == null ? null : String(file.fileId),
                  file.name?.trim() || null,
                  file.fileName?.trim() || null,
                  file.contentType ?? null,
                  file.main,
                  file.attachmentType,
                  file.confidential,
                  file.fileHash ?? null,
                  file.origin ?? null,
                  file.asanImzaSign ?? null,
                ]),
              ),
            ),
          ].sort(),
        );
      }

      async function assertAttachmentSnapshot(
        task: Engine.DiscoveredTask,
        attachments: readonly Engine.NormalizedAttachment[],
      ): Promise<void> {
        let current: Awaited<ReturnType<typeof getAttachmentsAny>>;
        try {
          current = await getAttachmentsAny(task);
        } catch (error) {
          if (
            !["AvisStopError", "AvisSessionChangedError"].includes(
              (error as Error).name,
            )
          )
            (error as Error).name = "AvisAttachmentCheckError";
          throw error;
        }
        if (
          attachmentSnapshot(current.data.attachmentFiles) !==
          attachmentSnapshot(attachments)
        ) {
          const error = new Error(
            "Qoşma siyahısı və ya fayl məlumatları emal zamanı dəyişdi; növbəti endirmə və oxunma əməliyyatı dayandırıldı. Emalı yenidən başladın.",
          );
          error.name = "AvisAttachmentsChangedError";
          throw error;
        }
      }

      async function preflightTask(
        task: Engine.DiscoveredTask,
      ): Promise<Engine.PreflightResult> {
        // S02409 disables these rows and excludes them from bulk selection.
        // Keep their position in the user's visible-row limit, like read rows.
        throwIfStopped();
        if (task.taskStatus === "IN_PROGRESS")
          return {
            task,
            eligible: false,
            skipReason: "IN_PROGRESS",
            reason: "Tapşırıq serverdə emal olunur (IN_PROGRESS); ötürüldü.",
            before: null,
          };
        const info = await getTaskInfoAny(task);
        if (taskInProgress(info.data))
          return {
            task,
            eligible: false,
            skipReason: "IN_PROGRESS",
            reason: "Tapşırıq serverdə emal olunur (IN_PROGRESS); ötürüldü.",
            before: info.data,
          };

        if (info.data?.isRead === true) {
          return {
            task,
            eligible: false,
            skipReason: "ALREADY_READ",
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

      function createTaskResult(
        preflight: Engine.PreflightResult,
      ): Engine.TaskResult {
        const task = preflight.task;
        return {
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

        const taskResult = createTaskResult(preflight);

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
          if (!attachments.length) {
            taskResult.status = "NO_ATTACHMENTS";
            taskResult.error =
              "Qoşma siyahısı boşdur; endirmə və oxunma təsdiqi aparılmadı.";
            return taskResult;
          }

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
            // Internal H00134 has different attachment id and storage fileId.
            // Only fileId is accepted by the captured File Storage contract.
            const fileId = file.fileId ?? null;
            const fileName = String(file?.name ?? "").trim();

            if (fileId === null) {
              taskResult.files.push({
                fileName,
                fileId: null,
                status: "MISSING_FILE_ID",
                error:
                  "Qoşmada File Storage fileId yoxdur; attachment id istifadə edilmir.",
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
                error: "Məxfi qoşma avtomatik endirilmir.",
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

            // The portal re-queries attachments between file requests. Refresh
            // here as well so a later private/replaced file is never requested
            // from the stale initial list. The first file uses the initial GET.
            if (file !== unique[0])
              await assertAttachmentSnapshot(task, attachments);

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
                async (retry) => {
                  if (retry) await assertAttachmentSnapshot(task, attachments);
                  await assertTaskAvailable(task);
                },
              );

              if (!fileResponse.ok) {
                void fileResponse.body?.cancel().catch(() => {});
                fail("File Storage HTTP " + fileResponse.status);
              }
              if (
                fileResponse.status !== 200 ||
                fileResponse.headers.has("content-range")
              ) {
                void fileResponse.body?.cancel().catch(() => {});
                fail(
                  "File Storage natamam cavab qaytardı; tam HTTP 200 faylı tələb olunur.",
                );
              }

              const contentType =
                fileResponse.headers.get("content-type") || "";
              const aliases = selected.filter(
                (alias) => String(alias.fileId) === file.fileId,
              );
              const documents = attachmentDocumentKinds(aliases);

              const bytes = await readResponse(
                fileResponse,
                CONFIG.MAX_FILE_SIZE_BYTES,
                `Fayl "${file.name || file.fileId}"`,
              );
              const blob = new Blob([bytes], { type: contentType });
              if (!blob.size) fail("Fayl boşdur.");
              if (blob.size > CONFIG.MAX_FILE_SIZE_BYTES) {
                fail("Fayl ölçüsü maksimum limitdən böyükdür.");
              }

              const disposition = getDispositionFileNames(
                fileResponse.headers.get("content-disposition"),
              );
              const originalName =
                file.name || disposition.preferred || file.fileId;

              const relatedNames = aliases
                .flatMap((alias) => [alias.name, alias.fileName])
                .filter((name): name is string => typeof name === "string");
              relatedNames.push(...disposition.names);
              const verification = await inspectFile(
                blob,
                originalName,
                relatedNames,
                aliases
                  .map((alias) => alias.contentType)
                  .filter((type): type is string => typeof type === "string"),
                documents,
              );

              if (
                (isJsonFileContentType(contentType) && !documents.json) ||
                (/^application\/problem\+json(?:\s*;|\s*$)/i.test(
                  contentType,
                ) &&
                  !documents.problemJson) ||
                (isHtmlContentType(contentType) &&
                  !documents.html &&
                  !documents.xml &&
                  !documents.officeHtml)
              ) {
                fail("Fayl əvəzinə JSON/HTML cavabı alındı: " + contentType);
              }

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

              // H00009 is an actual signed BDOC with a .pdf name in both
              // metadata and Content-Disposition. Preserve its source name in
              // the report and save the verified container with its real type.
              const downloadName =
                verification.type === "BDOC" &&
                /\.pdf[.\s]*$/i.test(originalName)
                  ? originalName.replace(/\.pdf[.\s]*$/i, ".adoc")
                  : originalName;
              const fileName = sanitizeFileName(downloadName);

              const sha256 = bytesToHex(await digestBytes(bytes, "SHA-256"));

              // A large body or signature check may outlive a metadata edit.
              // Recheck before saving the already fetched bytes to disk.
              await assertAttachmentSnapshot(task, attachments);
              await assertTaskAvailable(task);
              const saved = await triggerDownload(blob, fileName);

              taskResult.files.push({
                fileName,
                originalFileName: originalName,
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
                status: "DOWNLOAD_COMPLETED",
                downloadId: saved.id,
                actualFileName: saved.fileName,
                downloadConfirmed: true,
              });

              taskResult.counts.downloadTriggered++;
              log("FAYL UĞURLU:", fileName, blob.size, "byte");
            } catch (fileError) {
              if (
                [
                  "AvisStopError",
                  "AvisSessionChangedError",
                  "AvisAttachmentsChangedError",
                  "AvisAttachmentCheckError",
                  "AvisTaskInProgressError",
                  "AvisTaskCheckError",
                  "AvisTaskAlreadyReadError",
                ].includes((fileError as Error).name)
              )
                throw fileError;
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
            const issues = taskResult.files.filter((file) => file.error);
            const details = issues
              .slice(0, 3)
              .map(
                (file) =>
                  `${(file.fileName || file.fileId || "Adsız qoşma").slice(0, 250)}: ${file.error}`,
              );
            if (issues.length > details.length)
              details.push(
                `Əlavə ${issues.length - details.length} qoşmada problem var.`,
              );
            taskResult.error = [
              "Bütün qoşmalar uğurla endirilmədi.",
              ...details,
            ].join(" ");
            return taskResult;
          }

          if (task.taskType === "AdminDocReview") {
            // Only MAIN_SIGN is accepted as the AdminDocReview primary file.
            // Do not notify the server or mark read if it was not downloaded.
            const mainFileSucceeded = taskResult.files.some(
              (file) =>
                file.main === true &&
                file.attachmentType === "MAIN_SIGN" &&
                file.status === "DOWNLOAD_COMPLETED" &&
                file.downloadConfirmed === true,
            );

            if (!mainFileSucceeded) {
              taskResult.status = "MAIN_ATTACHMENT_NOT_CONFIRMED";
              taskResult.error =
                "AdminDocReview üçün MAIN_SIGN əsas qoşması uğurla endirilmədi və ya müəyyən edilmədi.";
              return taskResult;
            }

            const freshContext = await ensureAdminDocReviewContext(
              task,
              true,
              false,
            );
            if (adminReviewIsRead(freshContext)) {
              taskResult.status = "ALREADY_READ";
              taskResult.after = {
                isRead: true,
                taskStatus: freshContext.taskStatus,
                lastActionCode: freshContext.lastActionCode,
              };
              return taskResult;
            }
            const statusBeforeConfirmation = await getTaskInfoOptional(task);
            if (statusBeforeConfirmation.data?.isRead === true) {
              taskResult.status = "ALREADY_READ";
              taskResult.after = {
                isRead: true,
                downloaded: statusBeforeConfirmation.data.downloaded ?? null,
              };
              return taskResult;
            }
            let mutationResult = null;

            if (statusBeforeConfirmation.data?.downloaded !== true) {
              mutationResult = await markAdminDocReviewMainAttachmentDownloaded(
                task,
                attachments,
              );
            }

            const serverConfirmation = await waitForServerDownloaded(task);
            if (serverConfirmation.data?.isRead === true) {
              taskResult.status = "ALREADY_READ";
              taskResult.after = {
                isRead: true,
                downloaded: serverConfirmation.data.downloaded ?? null,
              };
              return taskResult;
            }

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
              const readConfirmation = await markAdminDocReviewRead(
                task,
                attachments,
              );
              if (!readConfirmation) {
                taskResult.status = "ALREADY_READ";
                taskResult.after = {
                  isRead: true,
                  taskStatus: task.adminDocReviewContext?.taskStatus ?? null,
                };
                return taskResult;
              }
              taskResult.readConfirmation = readConfirmation;

              const serverRead = await confirmAdminRead(task);
              taskResult.readConfirmation = {
                ...readConfirmation,
                confirmed: serverRead.confirmed,
                attempts: serverRead.attempts,
                isRead: serverRead.confirmed,
              };
              const updatedContext = serverRead.context;
              taskResult.after = {
                isRead: serverRead.confirmed,
                taskStatus: updatedContext.taskStatus,
                isNew: updatedContext.isNew,
                lastActionCode: updatedContext.lastActionCode,
                lastActionTs: updatedContext.lastActionTs,
                reviewCompleteAvailable:
                  updatedContext.actions?.reviewComplete ?? null,
              };
              if (!serverRead.confirmed) {
                taskResult.status = "SERVER_READ_UNCONFIRMED";
                taskResult.error =
                  "AdminDocReview complete qəbul edildi, lakin server oxunmanı təsdiqləmədi.";
                return taskResult;
              }

              taskResult.status = "READ_MARKED";
            } else {
              taskResult.status = "DOWNLOAD_COMPLETE";
            }
          } else {
            // Each document module has its own status, action and mutation
            // routes. The shared prerequisites apply to all three.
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
            if (serverDownload.data?.isRead === true) {
              taskResult.status = "ALREADY_READ";
              taskResult.after = {
                isRead: true,
                downloaded: serverDownload.data.downloaded ?? null,
              };
              return taskResult;
            }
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
                task.taskType +
                ": server downloaded=true təsdiq etmədi. " +
                "markAsRead göndərilmədi.";
              return taskResult;
            }

            const readContract = documentReadContract(task);
            if (readContract.enabled) {
              const actions = await apiJson<Record<string, unknown>>(
                readContract.actionsPath,
                task.taskType + " Read Actions",
              );
              validateTaskIdentity(
                task,
                actions,
                undefined,
                task.taskType + " Read Actions",
              );
              assertTaskNotInProgress(task, actions);
              const readStatusBeforeMutation = await getTaskInfoOptional(task);

              if (readStatusBeforeMutation.data?.isRead === true) {
                taskResult.after = {
                  downloaded: readStatusBeforeMutation.data.downloaded ?? null,
                  isRead: true,
                  taskStatus:
                    readStatusBeforeMutation.data.task?.status ?? null,
                };
                taskResult.status = "ALREADY_READ";
                return taskResult;
              }

              if (readStatusBeforeMutation.data?.downloaded !== true) {
                taskResult.status = "SERVER_DOWNLOAD_UNCONFIRMED";
                taskResult.error =
                  "Son status downloaded=true təsdiqini geri götürdü; markAsRead göndərilmədi.";
                taskResult.downloadConfirmation = {
                  statusEndpoint: readStatusBeforeMutation.path,
                  confirmed: false,
                  downloaded: readStatusBeforeMutation.data?.downloaded ?? null,
                  attempts: 1,
                  error: taskResult.error,
                };
                return taskResult;
              }

              if (
                !actions ||
                typeof actions !== "object" ||
                Array.isArray(actions) ||
                actions[readContract.actionKey] !== true
              )
                fail(
                  task.taskType +
                    ": aktual actions cavabında " +
                    readContract.actionKey +
                    "=true deyil; markAsRead göndərilmədi.",
                );

              const mutation = await markDocumentRead(task, attachments);
              taskResult.readConfirmation = mutation;
              const serverRead = await waitForServerRead(task);

              taskResult.readConfirmation = {
                ...mutation,
                confirmed: serverRead.confirmed,
                isRead: serverRead.data?.isRead ?? null,
                attempts: serverRead.attempts ?? 0,
                statusEndpoint:
                  serverRead.path || taskInfoPaths(task)[0] || null,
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
                  task.taskType +
                  ": markAsRead POST-u qəbul edildi, lakin server isRead=true təsdiq etmədi.";
                return taskResult;
              }

              taskResult.status = "READ_MARKED";
            } else {
              taskResult.status = "DOWNLOAD_COMPLETE";
            }
          }
        } catch (error) {
          if ((error as Error).name === "AvisTaskAlreadyReadError") {
            const info = (error as Error & { info: Engine.TaskInfo }).info;
            taskResult.status = "ALREADY_READ";
            taskResult.after = {
              isRead: true,
              downloaded: info.downloaded ?? null,
              taskStatus:
                info.task?.status ??
                info.adminDocReviewContext?.taskStatus ??
                null,
            };
            return taskResult;
          }
          taskResult.status =
            (error as Error).name === "AvisStopError"
              ? "STOPPED_BY_USER"
              : (error as Error).name === "AvisAttachmentsChangedError"
                ? "ATTACHMENTS_CHANGED"
                : taskResult.readConfirmation?.accepted
                  ? "SERVER_READ_UNCONFIRMED"
                  : "TASK_ERROR";
          taskResult.error = (error as Error).message;
          if (
            taskResult.readConfirmation?.accepted &&
            !taskResult.readConfirmation.confirmed
          ) {
            taskResult.readConfirmation.confirmed = false;
            taskResult.readConfirmation.error = taskResult.error;
          }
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
      log(
        "isNew və MainDocExaminedByUser oxunma statusu kimi istifadə edilmir.",
      );
      log(
        "Ardıcıllıq: bir bildiriş → bütün qoşmaların endirilməsi və yoxlanması → oxunma təsdiqi və ya xəta nəticəsi → növbəti bildiriş.",
      );
      log(
        "Bildirişdə xəta olarsa hesabatda saxlanılır və növbəti bildirişə keçilir. Sessiya xətası və istifadəçinin dayandırma əmri bütün emalı dayandırır.",
      );

      const preflightResults: Engine.PreflightResult[] = [];
      let haltedOnTask: Engine.HaltedTask | null = null;
      acknowledge({ started: true });

      for (const task of tasks) {
        if (sessionError) {
          haltedOnTask = {
            title: task.title,
            taskType: task.taskType,
            taskId: task.taskId,
            status: "TASK_ERROR",
            error: sessionError.message,
          };
          break;
        }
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
        const identity = task.taskType + "#" + task.taskId;
        if (processedTasks.has(identity)) continue;
        processedTasks.add(identity);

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
          preflightResults.push(check);
          const failed = createTaskResult(check);
          failed.status =
            (error as Error).name === "AvisStopError"
              ? "STOPPED_BY_USER"
              : "TASK_ERROR";
          failed.error = (error as Error).message;
          taskResults.push(failed);
          if (sessionError || failed.status === "STOPPED_BY_USER") {
            haltedOnTask = {
              title: task.title,
              taskType: task.taskType,
              taskId: task.taskId,
              status: failed.status,
              error: failed.error,
            };
            break;
          }
          warn("Bildiriş yoxlanmadı; növbəti bildirişə keçilir.", failed);
          await delay(CONFIG.TASK_DELAY_MS);
          continue;
        }

        preflightResults.push(check);

        log(
          "YOXLAMA:",
          task.taskType,
          task.taskId,
          check.eligible
            ? "ENDİRİLMƏ ÜÇÜN NAMİZƏDDİR"
            : "SKIP: " + check.reason,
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

        if (sessionError || result.status === "STOPPED_BY_USER") {
          haltedOnTask = {
            title: task.title,
            taskType: task.taskType,
            taskId: task.taskId,
            status: result.status,
            error: result.error || null,
          };
          warn(
            "Sessiya xətası və ya istifadəçinin əmri ilə emal dayandırıldı.",
            haltedOnTask,
          );
          break;
        }
        if (
          !["DOWNLOAD_COMPLETE", "READ_MARKED", "ALREADY_READ"].includes(
            result.status,
          )
        )
          warn("Bildirişdə xəta var; növbəti bildirişə keçilir.", result);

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

      const failedTasks = taskResults.filter(
        (task) =>
          ![
            "DOWNLOAD_COMPLETE",
            "READ_MARKED",
            "ALREADY_READ",
            "STOPPED_BY_USER",
          ].includes(task.status),
      );
      const stoppedByUser =
        haltedOnTask?.status === "STOPPED_BY_USER" ||
        (window.__AVIS_EXTENSION_STOP__ as boolean | undefined) === true;
      const summary: Engine.EngineSummary = {
        outcome: stoppedByUser
          ? "stopped"
          : haltedOnTask || failedTasks.length
            ? "error"
            : "success",
        taskErrors: failedTasks.length,
        completedWithErrors:
          !haltedOnTask && failedTasks.length > 0 && !stoppedByUser,
        filesDownloadedCompleted: allFiles.filter(
          (file) =>
            file.status === "DOWNLOAD_COMPLETED" && file.downloadConfirmed,
        ).length,
        processedTasks: taskResults.length,
        filesDownloadedTriggered: allFiles.filter(
          (x) =>
            x.status === "DOWNLOAD_COMPLETED" && x.downloadConfirmed === true,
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
        skippedAlreadyRead:
          skippedPreflights.filter(
            (check) => check.skipReason === "ALREADY_READ",
          ).length +
          taskResults.filter((task) => task.status === "ALREADY_READ").length,
        skippedInProgress: skippedPreflights.filter(
          (check) => check.skipReason === "IN_PROGRESS",
        ).length,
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
        intDocExamineReadMarked: taskResults.filter(
          (x) => x.taskType === "IntDocExamine" && x.status === "READ_MARKED",
        ).length,
        outDocExamineReadMarked: taskResults.filter(
          (x) => x.taskType === "OutDocExamine" && x.status === "READ_MARKED",
        ).length,
        examineDocServerDownloadUnconfirmed: taskResults.filter(
          (x) =>
            x.taskType === "ExamineDoc" &&
            x.status === "SERVER_DOWNLOAD_UNCONFIRMED",
        ).length,
        examineDocServerReadUnconfirmed: taskResults.filter(
          (x) =>
            x.taskType === "ExamineDoc" &&
            x.status === "SERVER_READ_UNCONFIRMED",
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
          (x) =>
            x.before?.downloaded !== true && x.before?.downloaded !== false,
        ).length,
        haltedOnTask: haltedOnTask,
        sequentialProcessing: true,
      };

      const runError =
        summary.outcome === "error"
          ? (haltedOnTask?.error ??
            `Emal xətalarla tamamlandı: ${summary.readMarkedTotal} bildiriş oxunmuş kimi təsdiqləndi, ${summary.taskErrors} bildirişdə xəta var. ` +
              failedTasks
                .slice(0, 3)
                .map(
                  (task) =>
                    `${task.title.slice(0, 200)}: ${task.error || task.status}`,
                )
                .join("; ") +
              (failedTasks.length > 3
                ? `; Əlavə ${failedTasks.length - 3} xəta tam hesabatdadır.`
                : ""))
          : undefined;
      const run = {
        version: "AVIS V12 — CAPTURE-BASED DOCUMENT READ CONTRACTS",
        startedAt,
        completedAt: new Date().toISOString(),
        config: { ...CONFIG },
        safety: {
          networkMethodsUsedByScript: ["GET", "POST", "PUT"],
          postEndpointsUsedOnlyForDocumentRead: [
            "/api/karg/public/v1/incoming/tasks/exec/{taskId}/markAsRead",
            "/api/internal/public/v1/tasks/acquaintce/{taskId}/markAsRead",
            "/api/outgoing/public/v1/tasks/acquaintance/{taskId}/markAsRead",
          ],
          putEndpointsUsedOnlyForAdminDocReview: [
            "/api/order/public/v1/tasks/review/downloaded/{taskNumber}",
            "/api/order/public/v1/tasks/review/complete/{taskNumber}",
          ],
          strictSequentialProcessing: true,
          waitForServerDownloadedTrue: true,
          adminDocReviewReadActionEnabled: CONFIG.MARK_ADMIN_DOC_REVIEW_AS_READ,
          examineDocReadActionEnabled: CONFIG.MARK_EXAMINE_DOC_AS_READ,
          intDocExamineReadActionEnabled: CONFIG.MARK_INT_DOC_EXAMINE_AS_READ,
          outDocExamineReadActionEnabled: CONFIG.MARK_OUT_DOC_EXAMINE_AS_READ,
          documentReadRequiresCurrentAction: true,
          examineDocReadRequiresServerDownloadedTrue: true,
          examineDocReadRequiresServerIsReadTrueAfterMutation: true,
          sendToReadOrSendForExamineInvoked: false,
          policyMode: SAFETY_POLICY.MODE,
          taskTypeAllowList: [...SUPPORTED_TASK_TYPES],
          unknownTaskTypesSkipped: unknownTypeSummary,
          stopQueueOnEligibleTaskFailure: false,
          stopQueueOnSessionFailure: true,
          attachmentDownloadsEnabled: true,
          taskExecutionEnabled: false,
          approvalWorkflowEnabled: false,
          signatureWorkflowEnabled: false,
          otherWorkflowActionsInvoked: false,
        },
        summary,
        error: runError,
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
        error: runError,
      };
      window.__AVIS_EXTENSION_RUNNING__ = false;
      window.__AVIS_EXTENSION_STOP__ = false;
      window.__AVIS_EXTENSION_RUN__ = undefined;
    })()
      .catch((error) => {
        const message = String((error as Error)?.message || error);
        acknowledge({ started: false, error: message });
        window.__AVIS_EXTENSION_RUNNING__ = false;
        window.__AVIS_EXTENSION_STOP__ = false;
        window.__AVIS_EXTENSION_RUN__ = undefined;
        window.__AVIS_EXTENSION_STATE__ = {
          running: false,
          failedAt: new Date().toISOString(),
          error: message,
        };
        console.error("[AVIS EXTENSION] Emal xətası:", error);
      })
      .finally(() => detachSessionObserver());
    return launched;
  };
});
