(async () => {
  "use strict";

  // ============================================================
  // AVIS INFORMATION-NOTICE POLICY
  //
  // A notice is eligible whenever its own selected-row action menu contains
  // an exact, visible and enabled "Tanış oldum" button.
  // Other actions in the same menu do NOT make it ineligible; they are
  // simply ignored and are NEVER clicked by this script.
  //
  // The script handles notices ONE AT A TIME, in table order:
  //   1. Inspect each notice's own action menu.
  //   2. If "Tanış oldum" is absent/hidden/disabled/ambiguous, skip it.
  //   3. If present, download and verify every attachment for that notice.
  //   4. Wait until AVIS reports downloaded=true on the server.
  //   5. Click "Tanış oldum", then click "Qəbul" only in its own dialog.
  //   6. Wait until AVIS confirms isRead=true before starting the next.
  //
  // No execution, review, approval, signature, registration or dispatch
  // actions are ever invoked. Any failure on an eligible notice halts
  // the queue so a later notice cannot overtake it.
  // ============================================================

  const SAFETY_POLICY = Object.freeze({
    MODE: "SEQUENTIAL_NOTICES_WHERE_MENU_CONTAINS_TANIS_OLDUM",
    READ_MENU_TEST_ID: "action-buttons-dropdown-menu",
    CONFIRMED_INTDOC_READ_TEST_ID: "apps.documents.internal.intDocExamine.read",
    REQUIRED_READ_BUTTON_TEXT: "Tanış oldum",
    READ_BUTTON_MUST_BE_VISIBLE_ENABLED_AND_SCOPED_TO_SELECTED_NOTICE_MENU: true,
    MENU_MUST_CONTAIN_TANIS_OLDUM_ACTION: true,
    PROCESS_ONE_NOTICE_TO_COMPLETION_BEFORE_NEXT: true,
    REQUIRE_SERVER_DOWNLOADED_TRUE_BEFORE_READ: true,
    REQUIRE_SERVER_IS_READ_TRUE_BEFORE_NEXT: true,
    IF_BUTTON_MISSING: "SKIP_WITHOUT_DOWNLOAD_OR_MUTATION",
    PROCESS_ALL_MATCHING_NOTICES: true,
    DOWNLOAD_ALL_ATTACHMENTS_BEFORE_ACKNOWLEDGEMENT: true,
    VERIFY_EACH_DOWNLOAD_BEFORE_ACKNOWLEDGEMENT: true,
    ACKNOWLEDGEMENT_METHOD: "CLICK_EXACT_VISIBLE_TANIS_OLDUM_BUTTON",
    CONFIRMATION_METHOD: "CLICK_QEBUL_ONLY_IN_TANIS_OLDUM_DIALOG",
    NEVER_INVOKE_ACTION_KEYS: Object.freeze([
      "submitForReview", "submitForExamine", "examine",
      "sendForExamine", "approve", "sign", "register", "dispatch"
    ]),
    ENABLE_ATTACHMENT_DOWNLOADS: true,
    ENABLE_MARK_AS_READ: true,
    ENABLE_BULK_MARK_AS_READ: false,
    ENABLE_TASK_EXECUTION: false,
    ENABLE_APPROVAL: false,
    ENABLE_SIGNATURE: false
  });

  // ============================================================
  // KARG AUTOMATION V3 — attachment inspection utility
  // Runs sequentially for every notice whose menu contains Tanış oldum.
  // ============================================================

  const CONFIG = {
    // All eligible notices; the safety policy still gates every task
    MAX_TASKS: 0,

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
    REQUEST_RETRIES: 1,
    SERVER_STATUS_POLL_ATTEMPTS: 8,
    SERVER_STATUS_POLL_INTERVAL_MS: 650,

    DOWNLOAD_DELAY_MS: 1200,
    TASK_DELAY_MS: 800,
    URL_REVOKE_DELAY_MS: 60000
  };

  const TAG = "[AVIS V7]";
  const startedAt = new Date().toISOString();
  const taskResults = [];
  const processedTasks = new Set();

  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const log = (...args) => console.log(TAG, ...args);
  const warn = (...args) => console.warn(TAG, ...args);
  const fail = message => { throw new Error(message); };

  function safeText(value, max = 250) {
    return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  }

  // ------------------------------------------------------------
  // 1. SESSION TOKEN
  // ------------------------------------------------------------

  const rawToken = localStorage.getItem("aztax-jwt");
  const token = rawToken?.match(
    /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/
  )?.[0];

  if (!token) {
    fail("JWT tapılmadı. AVİS portalına yenidən daxil olun.");
  }

  // ------------------------------------------------------------
  // 2. WEBPACK REQUEST ID GENERATOR
  // ------------------------------------------------------------

  function getWebpackRequire() {
    const names = Object.keys(window).filter(x => x.startsWith("webpackChunk"));

    for (const name of names) {
      const chunks = window[name];
      if (!Array.isArray(chunks)) continue;

      let req;
      try {
        chunks.push([
          ["karg_v3_" + Date.now()],
          {},
          runtime => { req = runtime; }
        ]);
      } catch {
        continue;
      }

      if (typeof req === "function") return req;
    }

    fail("Webpack runtime tapılmadı.");
  }

  const appRequire = getWebpackRequire();
  let requestModule;

  try {
    requestModule = appRequire(90205);
  } catch (error) {
    fail("Request ID modulu 90205 əldə edilmədi: " + error.message);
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
  // 3. GET-ONLY API HELPERS
  // ------------------------------------------------------------

  async function apiGet(path, accept = "application/json", extraHeaders = {}) {
    let lastError;

    for (let attempt = 0; attempt <= CONFIG.REQUEST_RETRIES; attempt++) {
      const requestId = makeRequestId();
      const headers = {
        Authorization: `Bearer ${token}`,
        "x-authorization": `Bearer ${token}`,
        "X-Request-Id": requestId,
        Accept: accept,
        ...(accept !== "*/*" ? { accepts: "application/json" } : {}),
        ...extraHeaders
      };

      try {
        const response = await fetch(new URL(path, location.origin), {
          method: "GET",
          credentials: "same-origin",
          headers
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

  async function apiJson(path, label) {
    const response = await apiGet(path);
    if (!response.ok) fail(`${label}: HTTP ${response.status}`);

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("application/json") && !contentType.includes("+json")) {
      fail(`${label}: JSON əvəzinə ${contentType || "naməlum content-type"} alındı.`);
    }

    return response.json();
  }

  async function optionalApiJson(path, label) {
    try {
      return { data: await apiJson(path, label), error: null };
    } catch (error) {
      warn(label, error.message);
      return { data: null, error: error.message };
    }
  }

  // ------------------------------------------------------------
  // 4. TASK DISCOVERY: DOM + REACT ROW PROPS
  // ------------------------------------------------------------

  function parseTaskKey(key, row, source) {
    if (typeof key !== "string") return null;
    const parts = key.split("#");
    if (parts.length < 4) return null;

    const [taskType, documentId, taskId, taskStatus] = parts;
    if (!taskType || !documentId || !taskId || !taskStatus) return null;

    const title =
      row?.querySelector?.('[data-testid^="name-"]')?.innerText?.trim() ||
      row?.innerText?.trim()?.split("\n")?.[0] ||
      "Adsız sənəd";

    const rowElement =
      row?.closest?.("[data-row-key]") ||
      row?.closest?.("tr,[role='row']") ||
      row ||
      null;

    return { taskType, documentId, taskId, taskStatus, title, source, rowElement };
  }

  function readReactTaskKeys(element) {
    const found = [];
    const ownKeys = Object.keys(element || {});

    for (const key of ownKeys) {
      if (key.startsWith("__reactProps$")) {
        const props = element[key];
        if (props?.["data-row-key"]) {
          found.push(props["data-row-key"]);
        }
        if (typeof props?.rowKey === "string") found.push(props.rowKey);
        if (typeof props?.recordKey === "string") found.push(props.recordKey);
      }

      if (key.startsWith("__reactFiber$")) {
        let fiber = element[key];
        for (let depth = 0; fiber && depth < 6; depth++, fiber = fiber.return) {
          const props = fiber.memoizedProps || fiber.pendingProps;
          if (!props) continue;
          if (typeof props["data-row-key"] === "string") found.push(props["data-row-key"]);
          if (typeof props.rowKey === "string") found.push(props.rowKey);
          if (typeof props.recordKey === "string") found.push(props.recordKey);
        }
      }
    }

    return [...new Set(found)];
  }

  const candidateElements = new Set([
    ...document.querySelectorAll("[data-row-key]"),
    ...document.querySelectorAll("tr,[role='row'],[data-testid^='row-']")
  ]);

  const discovered = [];
  const seenKeys = new Set();

  for (const element of candidateElements) {
    const keys = [];
    const domKey = element.getAttribute?.("data-row-key");
    if (domKey) keys.push(domKey);
    keys.push(...readReactTaskKeys(element));

    // React props can be attached to a child or a parent row container.
    let parent = element.parentElement;
    for (let depth = 0; parent && depth < 3; depth++, parent = parent.parentElement) {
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

  const eligibleTasks = discovered.filter(task =>
    task.taskType &&
    task.documentId &&
    task.taskId
  );

  const uniqueTasks = [...new Map(
    eligibleTasks.map(task => [task.taskId, task])
  ).values()];

  const tasks = CONFIG.MAX_TASKS > 0
    ? uniqueTasks.slice(0, CONFIG.MAX_TASKS)
    : uniqueTasks;

  console.table(discovered.map(task => ({
    title: task.title,
    taskType: task.taskType,
    documentId: task.documentId,
    taskId: task.taskId,
    status: task.taskStatus,
    candidateForButtonCheck: Boolean(task.taskType && task.documentId && task.taskId)
  })));

  log("Tapılan tapşırıq sətrləri (bütün statuslar):", discovered.length);
  log("Düymə yoxlamasına namizəd tapşırıqlar:", uniqueTasks.length);
  log("Yoxlanılacaq:", tasks.length);

  if (!tasks.length) {
    const detailHint = location.pathname.includes("incoming-document")
      ? "Hazırda sənədin detal səhifəsindəsiniz. Tapşırıqlarım cədvəlinə qayıdın və ya həmin tapşırığın siyahı sətrini DOM-da görünən edin."
      : "Səhifədə data-row-key tapılmadı. Tapşırıqlarım cədvəlinin tam yükləndiyini yoxlayın.";
    fail("Səhifədə yoxlanıla bilən tapşırıq sətri aşkar edilmədi. " + detailHint);
  }

  // ------------------------------------------------------------
  // 5. BYTE / HASH / BASE64 UTILITIES
  // ------------------------------------------------------------

  const CRC_TABLE = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    CRC_TABLE[n] = c >>> 0;
  }

  function crc32(bytes) {
    let crc = 0xFFFFFFFF;
    for (const byte of bytes) {
      crc = CRC_TABLE[(crc ^ byte) & 0xFF] ^ (crc >>> 8);
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  const toHex = value => value.toString(16).padStart(8, "0");
  const bytesToHex = bytes => [...bytes].map(value => value.toString(16).padStart(2, "0")).join("");

  function bytesToBase64(bytes) {
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  function base64ToBytes(value) {
    const clean = String(value || "").replace(/\s/g, "");
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function bytesToBase64Url(bytes) {
    return bytesToBase64(bytes)
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");
  }

  async function digestBytes(bytes, algorithm) {
    const result = await crypto.subtle.digest(algorithm, bytes);
    return new Uint8Array(result);
  }

  // ------------------------------------------------------------
  // 6. XML CANONICALIZATION 1.0 (inclusive, without comments)
  // ------------------------------------------------------------

  const XMLNS_NS = "http://www.w3.org/2000/xmlns/";
  const XML_NS = "http://www.w3.org/XML/1998/namespace";

  function escapeXmlText(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\r/g, "&#xD;");
  }

  function escapeXmlAttribute(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/"/g, "&quot;")
      .replace(/\t/g, "&#x9;")
      .replace(/\n/g, "&#xA;")
      .replace(/\r/g, "&#xD;");
  }

  function getInScopeNamespaces(element) {
    const chain = [];
    for (let node = element; node && node.nodeType === 1; node = node.parentNode) {
      chain.unshift(node);
    }

    const namespaces = new Map([["", ""], ["xml", XML_NS]]);

    for (const node of chain) {
      for (const attr of [...node.attributes]) {
        if (attr.namespaceURI === XMLNS_NS || attr.name === "xmlns" || attr.name.startsWith("xmlns:")) {
          const prefix = attr.name === "xmlns" ? "" : attr.localName;
          namespaces.set(prefix, attr.value);
        }
      }
    }

    return namespaces;
  }

  function inheritedXmlAttributes(element) {
    const chain = [];
    for (let node = element.parentNode; node && node.nodeType === 1; node = node.parentNode) {
      chain.unshift(node);
    }

    const inherited = new Map();
    for (const node of chain) {
      for (const attr of [...node.attributes]) {
        if (attr.namespaceURI === XML_NS && attr.name !== "xmlns") {
          inherited.set(attr.name, attr.value);
        }
      }
    }
    return inherited;
  }

  function canonicalizeXml(rootNode) {
    if (!rootNode || rootNode.nodeType !== 1) {
      throw new Error("C14N üçün XML element tapılmadı.");
    }

    const initialRendered = new Map([["", ""], ["xml", XML_NS]]);
    const inheritedXml = inheritedXmlAttributes(rootNode);

    function serializeElement(element, renderedNamespaces, isApex = false) {
      const inScope = getInScopeNamespaces(element);
      const declarations = [];

      for (const [prefix, uri] of inScope.entries()) {
        if (prefix === "xml" || prefix === "xmlns") continue;
        const previous = renderedNamespaces.has(prefix)
          ? renderedNamespaces.get(prefix)
          : null;
        if (previous !== uri) declarations.push([prefix, uri]);
      }

      declarations.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);

      const renderedNext = new Map(renderedNamespaces);
      for (const [prefix, uri] of declarations) renderedNext.set(prefix, uri);

      const attrs = [];
      if (isApex && inheritedXml.size) {
        for (const [name, value] of inheritedXml.entries()) {
          if (!element.hasAttribute(name)) attrs.push({ name, value, namespaceURI: XML_NS, localName: name.split(":").pop() });
        }
      }

      for (const attr of [...element.attributes]) {
        if (attr.namespaceURI === XMLNS_NS || attr.name === "xmlns" || attr.name.startsWith("xmlns:")) continue;
        attrs.push({
          name: attr.name,
          value: attr.value,
          namespaceURI: attr.namespaceURI || "",
          localName: attr.localName || attr.name
        });
      }

      attrs.sort((a, b) => {
        const au = a.namespaceURI || "";
        const bu = b.namespaceURI || "";
        if (au !== bu) return au < bu ? -1 : 1;
        if (a.localName !== b.localName) return a.localName < b.localName ? -1 : 1;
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
          output += serializeElement(child, renderedNext, false);
        } else if (child.nodeType === 3 || child.nodeType === 4) {
          output += escapeXmlText(child.nodeValue || "");
        } else if (child.nodeType === 7) {
          const data = child.nodeValue || "";
          output += data ? `<?${child.nodeName} ${data}?>` : `<?${child.nodeName}?>`;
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

  function readDer(bytes, offset) {
    if (offset >= bytes.length) throw new Error("DER sərhəd xətası.");
    const tag = bytes[offset++];
    if (offset >= bytes.length) throw new Error("DER length yoxdur.");
    let length = bytes[offset++];

    if (length & 0x80) {
      const count = length & 0x7F;
      if (!count || count > 4 || offset + count > bytes.length) throw new Error("DER length formatı dəstəklənmir.");
      length = 0;
      for (let i = 0; i < count; i++) length = length * 256 + bytes[offset++];
    }

    const start = offset;
    const end = start + length;
    if (end > bytes.length) throw new Error("DER element sərhəddən çıxır.");
    return { tag, start, end, next: end };
  }

  function derChildren(bytes, parent) {
    const out = [];
    let offset = parent.start;
    while (offset < parent.end) {
      const item = readDer(bytes, offset);
      if (item.end > parent.end) throw new Error("DER child sərhədi yanlışdır.");
      out.push(item);
      offset = item.next;
    }
    return out;
  }

  function normalizeInteger(bytes) {
    let start = 0;
    while (start < bytes.length - 1 && bytes[start] === 0) start++;
    return bytes.slice(start);
  }

  function certificateRsaKey(certDer) {
    const outer = readDer(certDer, 0);
    if (outer.tag !== 0x30) throw new Error("X509 Certificate SEQUENCE tapılmadı.");
    const outerParts = derChildren(certDer, outer);
    const tbs = outerParts[0];
    if (!tbs || tbs.tag !== 0x30) throw new Error("TBSCertificate tapılmadı.");

    const tbsParts = derChildren(certDer, tbs);
    let index = 0;
    if (tbsParts[index]?.tag === 0xA0) index++;
    // serial, signature, issuer, validity, subject -> SPKI
    index += 5;
    const spki = tbsParts[index];
    if (!spki || spki.tag !== 0x30) throw new Error("SubjectPublicKeyInfo tapılmadı.");

    const spkiParts = derChildren(certDer, spki);
    const bitString = spkiParts[1];
    if (!bitString || bitString.tag !== 0x03 || bitString.start >= bitString.end) {
      throw new Error("Certificate RSA BIT STRING tapılmadı.");
    }

    const unusedBits = certDer[bitString.start];
    if (unusedBits !== 0) throw new Error("RSA BIT STRING unused bits sıfır deyil.");

    const rsaBytes = certDer.slice(bitString.start + 1, bitString.end);
    const rsaSeq = readDer(rsaBytes, 0);
    if (rsaSeq.tag !== 0x30) throw new Error("RSAPublicKey SEQUENCE tapılmadı.");
    const rsaParts = derChildren(rsaBytes, rsaSeq);
    if (rsaParts.length < 2 || rsaParts[0].tag !== 0x02 || rsaParts[1].tag !== 0x02) {
      throw new Error("RSA modulus/exponent tapılmadı.");
    }

    return {
      modulus: normalizeInteger(rsaBytes.slice(rsaParts[0].start, rsaParts[0].end)),
      exponent: normalizeInteger(rsaBytes.slice(rsaParts[1].start, rsaParts[1].end))
    };
  }

  function equalBytes(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    let mismatch = 0;
    for (let i = 0; i < a.length; i++) mismatch |= a[i] ^ b[i];
    return mismatch === 0;
  }

  function findById(xmlDoc, id) {
    return [...xmlDoc.getElementsByTagName("*")].find(element =>
      element.getAttribute("Id") === id ||
      element.getAttribute("ID") === id ||
      element.getAttribute("id") === id ||
      element.getAttributeNS("http://www.w3.org/XML/1998/namespace", "id") === id
    ) || null;
  }

  function findDescendant(parent, localName, namespaceURI = null) {
    if (!parent) return null;
    return [...parent.getElementsByTagName("*")].find(element =>
      element.localName === localName &&
      (!namespaceURI || element.namespaceURI === namespaceURI)
    ) || null;
  }

  // ------------------------------------------------------------
  // 8. BDOC SIGNATURE AND REFERENCE VERIFICATION
  // ------------------------------------------------------------

  async function verifyBdocSignature(extracted) {
    const DS_NS = "http://www.w3.org/2000/09/xmldsig#";
    const XADES_NS = "http://uri.etsi.org/01903/v1.3.2#";
    const SHA512_URI = "http://www.w3.org/2001/04/xmlenc#sha512";
    const SHA256_URI = "http://www.w3.org/2001/04/xmlenc#sha256";
    const C14N_URI = "http://www.w3.org/TR/2001/REC-xml-c14n-20010315";
    const RSA_SHA512_URI = "http://www.w3.org/2001/04/xmldsig-more#rsa-sha512";

    const signatureName = [...extracted.keys()].find(name =>
      /^META-INF\/signature.*\.xml$/i.test(name)
    );
    if (!signatureName) {
      return { verified: false, status: "INVALID", error: "Signature XML tapılmadı." };
    }

    const signatureXmlBytes = extracted.get(signatureName);
    const signatureXML = new TextDecoder("utf-8").decode(signatureXmlBytes);
    const xmlDoc = new DOMParser().parseFromString(signatureXML, "application/xml");
    if (xmlDoc.getElementsByTagName("parsererror").length) {
      return { verified: false, status: "INVALID", error: "Signature XML parse xətası." };
    }

    const signature = [...xmlDoc.getElementsByTagNameNS(DS_NS, "Signature")][0];
    const signedInfo = [...xmlDoc.getElementsByTagNameNS(DS_NS, "SignedInfo")][0];
    const signatureValueElement = [...xmlDoc.getElementsByTagNameNS(DS_NS, "SignatureValue")][0];
    const rsaKeyValue = [...xmlDoc.getElementsByTagNameNS(DS_NS, "RSAKeyValue")][0];
    const certificateElement = [...xmlDoc.getElementsByTagNameNS(DS_NS, "X509Certificate")][0];

    if (!signature || !signedInfo || !signatureValueElement || !rsaKeyValue || !certificateElement) {
      return { verified: false, status: "INVALID", error: "Signature, SignedInfo, SignatureValue, RSAKeyValue və ya X509Certificate çatışmır." };
    }

    const canonicalizationMethod = findDescendant(signedInfo, "CanonicalizationMethod", DS_NS)?.getAttribute("Algorithm") || null;
    const signatureMethod = findDescendant(signedInfo, "SignatureMethod", DS_NS)?.getAttribute("Algorithm") || null;

    if (canonicalizationMethod !== C14N_URI) {
      return { verified: false, status: "NOT_VERIFIED", error: "Dəstəklənməyən C14N: " + canonicalizationMethod };
    }
    if (signatureMethod !== RSA_SHA512_URI) {
      return { verified: false, status: "NOT_VERIFIED", error: "Dəstəklənməyən signature method: " + signatureMethod };
    }

    const modulusElement = findDescendant(rsaKeyValue, "Modulus", DS_NS);
    const exponentElement = findDescendant(rsaKeyValue, "Exponent", DS_NS);
    if (!modulusElement || !exponentElement) {
      return { verified: false, status: "INVALID", error: "RSA modulus/exponent tapılmadı." };
    }

    const modulus = normalizeInteger(base64ToBytes(modulusElement.textContent));
    const exponent = normalizeInteger(base64ToBytes(exponentElement.textContent));
    const certDer = base64ToBytes(certificateElement.textContent);
    const certKey = certificateRsaKey(certDer);
    const certificateKeyMatches =
      equalBytes(modulus, certKey.modulus) && equalBytes(exponent, certKey.exponent);

    const referenceResults = [];
    const references = [...signedInfo.children].filter(element => element.localName === "Reference");

    for (const reference of references) {
      const uri = reference.getAttribute("URI") || "";
      const digestMethod = findDescendant(reference, "DigestMethod", DS_NS);
      const digestValue = findDescendant(reference, "DigestValue", DS_NS);
      const algorithm = digestMethod?.getAttribute("Algorithm") || null;
      const expected = (digestValue?.textContent || "").replace(/\s/g, "");
      const transforms = findDescendant(reference, "Transforms", DS_NS);

      let sourceBytes = null;
      let status = "NOT_VERIFIED";
      let actual = null;
      let reason = null;

      if (!expected) {
        status = "INVALID";
        reason = "DigestValue boşdur.";
      } else if (transforms) {
        reason = "Transforms mövcuddur; bu versiyada yalnız transforms-suz C14N dəstəklənir.";
      } else if (uri.startsWith("#")) {
        const target = findById(xmlDoc, uri.slice(1));
        if (!target) {
          status = "INVALID";
          reason = "Fragment URI target tapılmadı.";
        } else {
          sourceBytes = new TextEncoder().encode(canonicalizeXml(target));
        }
      } else if (uri) {
        let path;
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
        let digestAlgorithm;
        if (algorithm === SHA512_URI) digestAlgorithm = "SHA-512";
        else if (algorithm === SHA256_URI) digestAlgorithm = "SHA-256";
        else reason = "Dəstəklənməyən digest algorithm: " + algorithm;

        if (digestAlgorithm) {
          const digest = await digestBytes(sourceBytes, digestAlgorithm);
          actual = bytesToBase64(digest);
          status = actual === expected ? "VALID" : "INVALID";
          if (status === "INVALID") reason = "Hesablanmış digest DigestValue ilə uyğun gəlmir.";
        }
      }

      referenceResults.push({
        uri,
        algorithm,
        status,
        expectedDigest: expected,
        actualDigest: actual,
        reason
      });
    }

    // XAdES SigningCertificate digest: SHA-512 over signer certificate DER.
    const signingCertDigestElement = findDescendant(xmlDoc, "SigningCertificate", XADES_NS);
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
        const actualCertDigest = bytesToBase64(await digestBytes(certDer, "SHA-512"));
        const expectedCertDigest = certDigestValue.textContent.replace(/\s/g, "");
        certificateDigestStatus = actualCertDigest === expectedCertDigest ? "VALID" : "INVALID";
      }
    }

    const canonicalSignedInfo = new TextEncoder().encode(canonicalizeXml(signedInfo));
    const signatureBytes = base64ToBytes(signatureValueElement.textContent);

    const jwk = {
      kty: "RSA",
      n: bytesToBase64Url(modulus),
      e: bytesToBase64Url(exponent),
      alg: "RS512",
      ext: true
    };

    const publicKey = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-512" },
      false,
      ["verify"]
    );

    const rsaVerified = await crypto.subtle.verify(
      { name: "RSASSA-PKCS1-v1_5" },
      publicKey,
      signatureBytes,
      canonicalSignedInfo
    );

    const referencesValid =
      referenceResults.length > 0 &&
      referenceResults.every(result => result.status === "VALID");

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
      limitation: "RSA imzası və daxili digest-lər yoxlanılır. Sertifikat zəncirinin tam etibarı və canlı OCSP/CRL statusu bu skriptin yoxlamasına daxil deyil."
    };
  }

  // ------------------------------------------------------------
  // 9. ZIP / BDOC ANALYZER
  // ------------------------------------------------------------

  async function inspectZip(blob, fileName) {
    if (blob.size > CONFIG.MAX_VERIFY_SIZE_BYTES) {
      const isBdocExtension = /\.(adoc|bdoc)$/i.test(fileName);
      return {
        valid: isBdocExtension ? false : null,
        type: isBdocExtension ? "BDOC_NOT_DEEP_VERIFIED" : "ZIP_NOT_DEEP_VERIFIED",
        error: `Arxiv ${CONFIG.MAX_VERIFY_SIZE_BYTES} baytlıq yoxlama limitini keçir; BDOC üçün dərin yoxlama aparılmadı.`
      };
    }

    const buffer = await blob.arrayBuffer();
    const view = new DataView(buffer);

    const u16 = p => {
      if (p < 0 || p + 2 > buffer.byteLength) fail("ZIP UINT16 sərhəd xətası.");
      return view.getUint16(p, true);
    };
    const u32 = p => {
      if (p < 0 || p + 4 > buffer.byteLength) fail("ZIP UINT32 sərhəd xətası.");
      return view.getUint32(p, true);
    };

    let eocd = -1;
    for (let i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 65557); i--) {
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
      disk !== 0 || centralDisk !== 0 || entriesOnDisk !== totalEntries ||
      totalEntries === 0xFFFF || centralSize === 0xFFFFFFFF || centralOffset === 0xFFFFFFFF
    ) {
      fail("ZIP64 və ya multi-disk ZIP dəstəklənmir.");
    }
    if (centralOffset + centralSize > eocd) fail("ZIP Central Directory sərhəd xətası.");

    const decoder = new TextDecoder("utf-8");
    const entries = [];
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

      if (compressedSize === 0xFFFFFFFF || uncompressedSize === 0xFFFFFFFF || localOffset === 0xFFFFFFFF) {
        fail("ZIP64 entry aşkarlandı.");
      }
      if (flags & 1) fail("Şifrələnmiş ZIP entry dəstəklənmir.");

      const nameBytes = new Uint8Array(buffer, offset + 46, nameLength);
      const name = decoder.decode(nameBytes);
      if (names.has(name)) fail("ZIP daxilində təkrarlanan fayl adı: " + name);
      names.add(name);

      entries.push({ name, flags, method, expectedCRC, compressedSize, uncompressedSize, localOffset });
      offset += 46 + nameLength + extraLength + commentLength;
    }

    if (offset !== centralOffset + centralSize) {
      fail("Central Directory ölçüsü entry-lərlə uyğun gəlmir.");
    }

    const extracted = new Map();
    const integrity = [];

    for (const entry of entries) {
      const p = entry.localOffset;
      if (p + 30 > buffer.byteLength || u32(p) !== 0x04034b50) {
        fail("Local ZIP header xətası: " + entry.name);
      }

      const localMethod = u16(p + 8);
      const localFlags = u16(p + 6);
      const localNameLength = u16(p + 26);
      const localExtraLength = u16(p + 28);
      const localName = decoder.decode(new Uint8Array(buffer, p + 30, localNameLength));

      if (localName !== entry.name || localMethod !== entry.method || ((localFlags ^ entry.flags) & 1)) {
        fail("Local və Central Directory header-ləri uyğun deyil: " + entry.name);
      }

      const start = p + 30 + localNameLength + localExtraLength;
      const end = start + entry.compressedSize;
      if (end > buffer.byteLength) fail("ZIP entry sərhəddən kənara çıxır: " + entry.name);

      const compressed = blob.slice(start, end);
      let bytes;

      if (entry.method === 0) {
        bytes = new Uint8Array(await compressed.arrayBuffer());
      } else if (entry.method === 8) {
        if (typeof DecompressionStream === "undefined") fail("DecompressionStream dəstəklənmir.");
        const stream = compressed.stream().pipeThrough(new DecompressionStream("deflate-raw"));
        bytes = new Uint8Array(await new Response(stream).arrayBuffer());
      } else {
        fail("Dəstəklənməyən ZIP compression method: " + entry.method);
      }

      if (bytes.length !== entry.uncompressedSize) fail("ZIP fayl ölçüsü uyğun deyil: " + entry.name);
      const actualCRC = crc32(bytes);
      if (actualCRC !== entry.expectedCRC) fail("CRC32 uyğun deyil: " + entry.name);

      extracted.set(entry.name, bytes);
      integrity.push({
        name: entry.name,
        size: bytes.length,
        crc32: toHex(entry.expectedCRC),
        status: "VALID"
      });
    }

    const mimeBytes = extracted.get("mimetype");
    const mimeType = mimeBytes ? decoder.decode(mimeBytes).trim() : null;
    const isBdoc = mimeType === "application/vnd.bdoc-1.0";

    if (!isBdoc) {
      return {
        valid: integrity.every(item => item.status === "VALID"),
        type: "ZIP",
        mimeType,
        entries: integrity,
        cryptoSignatureVerified: false,
        signature: null
      };
    }

    if (!CONFIG.VERIFY_BDOC_SIGNATURE) {
      return {
        valid: false,
        type: "BDOC",
        mimeType,
        entries: integrity,
        cryptoSignatureVerified: false,
        error: "BDOC kriptoqrafik imza yoxlaması konfiqurasiyada söndürülüb."
      };
    }

    const signature = await verifyBdocSignature(extracted);
    const valid =
      integrity.every(item => item.status === "VALID") &&
      signature.verified === true;

    return {
      valid,
      type: "BDOC",
      mimeType,
      entries: integrity,
      signature,
      cryptoSignatureVerified: signature.verified === true,
      certificateTrustChainVerified: false
    };
  }

  async function inspectFile(blob, fileName) {
    if (!blob.size) return { valid: false, type: "EMPTY", error: "Fayl boşdur." };
    if (!CONFIG.VERIFY_FILES) return { valid: null, type: "NOT_CHECKED" };

    if (blob.size > CONFIG.MAX_FILE_SIZE_BYTES) {
      return { valid: false, type: "TOO_LARGE", error: `Fayl ${CONFIG.MAX_FILE_SIZE_BYTES} bayt limitini keçir.` };
    }

    const firstBytes = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
    const isZip = firstBytes[0] === 0x50 && firstBytes[1] === 0x4B;

    if (isZip) return inspectZip(blob, fileName);

    if (/\.(adoc|bdoc)$/i.test(fileName)) {
      return { valid: false, type: "BDOC", error: "ADOC/BDOC faylında ZIP imzası tapılmadı." };
    }

    if (/\.pdf$/i.test(fileName)) {
      const header = await blob.slice(0, 5).text();
      return { valid: header === "%PDF-", type: "PDF", error: header === "%PDF-" ? null : "PDF imzası düzgün deyil." };
    }

    return {
      valid: CONFIG.ALLOW_UNVERIFIED_BINARY_DOWNLOAD ? null : false,
      type: "BINARY",
      note: "Fayl boş deyil; format üzrə dərin yoxlama tətbiq edilməyib."
    };
  }

  // ------------------------------------------------------------
  // 10. FILE NAMES AND DOWNLOAD
  // ------------------------------------------------------------

  function getDispositionFileName(header) {
    if (!header) return null;
    const extended = header.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
    if (extended) {
      try { return decodeURIComponent(extended[1].trim().replace(/^"|"$/g, "")); }
      catch { /* fall through */ }
    }
    const normal = header.match(/filename\s*=\s*(?:"([^"]+)"|([^;]+))/i);
    return normal ? (normal[1] || normal[2]).trim() : null;
  }

  function sanitizeFileName(value) {
    return String(value || "document.bin")
      .replace(/[\\/:*?"<>|\u0000-\u001F]/g, "_")
      .replace(/^\.+/, "")
      .trim() || "document.bin";
  }

  async function triggerDownload(blob, fileName) {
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

    await delay(CONFIG.DOWNLOAD_DELAY_MS);
    return true;
  }

  // ------------------------------------------------------------
  // 11. ALL-TYPE TASK PROCESSING
  // ------------------------------------------------------------

  function isVisibleElement(element) {
    if (!(element instanceof Element)) return false;
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.display !== "none" &&
      style.visibility !== "hidden" &&
      Number(style.opacity || 1) !== 0 &&
      rect.width > 0 && rect.height > 0;
  }

  function normalizedText(element) {
    return String(element?.innerText || element?.textContent || "")
      .replace(/\s+/g, " ").trim();
  }

  function taskInfoPaths(task) {
    const internal = "/api/internal/public/v1/tasks/acquaintce/" +
      encodeURIComponent(task.taskId);
    const karg = "/api/karg/public/v1/incoming/tasks/exec/" +
      encodeURIComponent(task.taskId) + "/readTaskInfo";
    return task.taskType === "ExamineDoc" ? [karg, internal] : [internal, karg];
  }

  function attachmentPaths(task) {
    const outgoing = "/api/outgoing/public/v1/documents/" +
      encodeURIComponent(task.documentId) + "/attachmentFiles";
    const internal = "/api/internal/public/v1/documents/" +
      encodeURIComponent(task.documentId) + "/attachmentFiles";
    const kargIncoming = "/api/karg/public/v1/incoming/documents/" +
      encodeURIComponent(task.documentId) + "/attachmentFiles";

    // Proven by browser traces:
    // OutDocExamine -> /api/outgoing/public/v1/documents/{id}/attachmentFiles
    // ExamineDoc    -> /api/karg/public/v1/incoming/documents/{id}/attachmentFiles
    // For other task types, try only these known attachment API families.
    const preferred = task.taskType === "OutDocExamine"
      ? [outgoing, internal, kargIncoming]
      : task.taskType === "ExamineDoc"
        ? [kargIncoming, internal, outgoing]
        : [outgoing, kargIncoming, internal];

    return [...new Set(preferred)];
  }

  async function apiJsonFromCandidates(paths, label, validator) {
    const failures = [];

    for (const path of paths) {
      const response = await apiGet(path);

      if (response.ok) {
        const contentType = response.headers.get("content-type") || "";
        if (!contentType.includes("application/json") &&
            !contentType.includes("+json")) {
          failures.push(path + " — JSON deyil: " + contentType);
          continue;
        }

        const data = await response.json();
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

  async function getTaskInfoAny(task) {
    return apiJsonFromCandidates(
      taskInfoPaths(task),
      "Task Info",
      data => data && typeof data === "object" &&
        !Array.isArray(data) &&
        ("isRead" in data || "downloaded" in data || "task" in data)
    );
  }

  async function getTaskInfoOptional(task) {
    try {
      return await getTaskInfoAny(task);
    } catch (error) {
      warn("Task Info yoxlanmadı:", task.taskId, error.message);
      return { data: null, path: null, error: error.message };
    }
  }

  async function waitForServerDownloaded(task) {
    let last = { data: null, path: null, error: null };

    for (let attempt = 0; attempt < CONFIG.SERVER_STATUS_POLL_ATTEMPTS; attempt++) {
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
      attempts: CONFIG.SERVER_STATUS_POLL_ATTEMPTS
    };
  }

  async function waitForServerRead(task) {
    let last = { data: null, path: null, error: null };

    for (let attempt = 0; attempt < CONFIG.SERVER_STATUS_POLL_ATTEMPTS; attempt++) {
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
      attempts: CONFIG.SERVER_STATUS_POLL_ATTEMPTS
    };
  }

  async function getAttachmentsAny(task) {
    return apiJsonFromCandidates(
      attachmentPaths(task),
      "Attachment Files",
      data => Array.isArray(data?.attachmentFiles)
    );
  }

  function findTaskRow(task) {
    for (const element of document.querySelectorAll("[data-row-key]")) {
      const parts = (element.getAttribute("data-row-key") || "").split("#");
      if (parts[2] === task.taskId) {
        return element.closest("tr,[role='row']") || element;
      }
    }
    return task.rowElement || null;
  }

  function findSelectionControl(row) {
    return row?.querySelector?.(
      'input[type="checkbox"],[role="checkbox"],[data-testid*="checkbox" i]'
    ) || null;
  }

  function isControlChecked(control) {
    if (!control) return false;
    if ("checked" in control && control.checked === true) return true;
    return control.getAttribute("aria-checked") === "true" ||
      control.classList?.contains("ant-checkbox-checked") ||
      control.classList?.contains("Mui-checked") ||
      control.classList?.contains("is-checked");
  }

  function rowTaskId(row) {
    const key = row?.getAttribute?.("data-row-key") ||
      row?.closest?.("[data-row-key]")?.getAttribute?.("data-row-key") || "";
    return key.split("#")[2] || null;
  }

  async function selectOnlyTaskRow(task) {
    const byTask = new Map();

    for (const element of document.querySelectorAll("[data-row-key]")) {
      const id = rowTaskId(element);
      if (!id || byTask.has(id)) continue;
      byTask.set(id, element.closest("tr,[role='row']") || element);
    }

    const targetRow = findTaskRow(task);
    if (!targetRow) return false;

    for (const [id, row] of byTask.entries()) {
      if (id === task.taskId) continue;
      const control = findSelectionControl(row);
      if (isControlChecked(control)) {
        (control.closest("label") || control).click();
        await delay(100);
      }
    }

    const targetControl = findSelectionControl(targetRow);
    if (!targetControl) {
      const selected =
        targetRow.getAttribute("aria-selected") === "true" ||
        targetRow.classList.contains("selected") ||
        targetRow.classList.contains("ant-table-row-selected");
      if (!selected) return false;
    } else if (!isControlChecked(targetControl)) {
      (targetControl.closest("label") || targetControl).click();
      await delay(150);
    }

    const selectedIds = [];
    for (const [id, row] of byTask.entries()) {
      const control = findSelectionControl(row);
      const selected =
        isControlChecked(control) ||
        row.getAttribute("aria-selected") === "true" ||
        row.classList.contains("selected") ||
        row.classList.contains("ant-table-row-selected");
      if (selected) selectedIds.push(id);
    }

    return selectedIds.length === 1 && selectedIds[0] === task.taskId;
  }

  function findExactReadButtons(task) {
    // This menu is opened only after the requested row has been selected
    // and its own action-menu trigger has been clicked. Therefore the menu
    // itself scopes the lookup to the current notice.
    const menuRoots = [
      ...document.querySelectorAll(
        '[data-testid="action-buttons-dropdown-menu"].action-buttons-dropdown-menu'
      )
    ].filter(isVisibleElement);

    if (menuRoots.length !== 1) return [];

    const menuRoot = menuRoots[0];
    const selector = 'button,[role="button"],[role="menuitem"]';
    const candidates = [...menuRoot.querySelectorAll(selector)]
      .filter(isVisibleElement);

    // A menu item may wrap a real button. Keep only the innermost control
    // for each entry so the same label is not counted twice.
    const actions = candidates.filter(element =>
      !candidates.some(other =>
        other !== element && element.contains(other)
      )
    );

    // Other actions in this menu are perfectly acceptable. Only an exact,
    // enabled "Tanış oldum" entry makes this notice eligible.
    const readButtons = actions.filter(button =>
      normalizedText(button) === SAFETY_POLICY.REQUIRED_READ_BUTTON_TEXT &&
      !button.disabled &&
      button.getAttribute("aria-disabled") !== "true"
    );

    // No matching button => caller skips the notice. Multiple matches are
    // ambiguous, so fail closed rather than risk clicking the wrong entry.
    return readButtons.length === 1 ? readButtons : [];
  }
  async function waitForExactReadButtons(task, timeoutMs = 1800) {
    const started = Date.now();

    while (Date.now() - started < timeoutMs) {
      const buttons = findExactReadButtons(task);
      if (buttons.length) return buttons;
      await delay(100);
    }

    return findExactReadButtons(task);
  }

  function buttonMetadata(button) {
    return {
      text: normalizedText(button),
      testId: button.getAttribute("data-testid") ||
        button.closest("[data-testid]")?.getAttribute("data-testid") || null,
      role: button.getAttribute("data-role") ||
        button.getAttribute("role") ||
        button.closest("[data-role]")?.getAttribute("data-role") || null,
      menuTestId: button.closest(
        '[data-testid="action-buttons-dropdown-menu"]'
      )?.getAttribute("data-testid") || null,
      disabled: Boolean(
        button.disabled || button.getAttribute("aria-disabled") === "true"
      )
    };
  }

  function isUsableReadButton(button) {
    if (!button || !button.isConnected || !isVisibleElement(button)) return false;
    const metadata = buttonMetadata(button);
    return (
      metadata.text === SAFETY_POLICY.REQUIRED_READ_BUTTON_TEXT &&
      metadata.disabled === false &&
      metadata.menuTestId === SAFETY_POLICY.READ_MENU_TEST_ID
    );
  }

  function findActionMenuTriggers(row) {
    if (!row) return [];

    const taskRow = row.matches?.("tr,[role='row']")
      ? row
      : (row.closest?.("tr,[role='row']") || row);

    const selector = [
      'button[data-testid="getDropdownIcon"]',
      'button[aria-haspopup="menu"]',
      '[role="button"][aria-haspopup="menu"]',
      'button[data-testid*="action" i]',
      '[role="button"][data-testid*="action" i]',
      'button[data-testid*="menu" i]',
      '[role="button"][data-testid*="menu" i]',
      'button[aria-label*="əməliyyat" i]',
      '[role="button"][aria-label*="əməliyyat" i]',
      'button[title*="əməliyyat" i]',
      'button[aria-label*="more" i]',
      'button[title*="more" i]'
    ].join(",");

    // Prefer the task's fixed-right Actions cell, not another dropdown
    // elsewhere in the table or page.
    const actionsCell = taskRow.querySelector('[data-testid^="actions-"]');
    const scopes = actionsCell ? [actionsCell, taskRow] : [taskRow];

    for (const scope of scopes) {
      const matches = [...scope.querySelectorAll(selector)]
        .filter(isVisibleElement);
      if (matches.length) return [...new Set(matches)];
    }

    return [];
  }

  async function locateTaskReadButton(task) {
    document.dispatchEvent(new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true
    }));
    await delay(80);

    if (!await selectOnlyTaskRow(task)) {
      return {
        button: null,
        reason: "Tapşırığı cədvəldə ayrıca seçmək mümkün olmadı."
      };
    }

    const row = findTaskRow(task);
    const triggers = findActionMenuTriggers(row);

    if (triggers.length !== 1) {
      return {
        button: null,
        reason: triggers.length === 0
          ? "Bu tapşırığın Əməliyyatlar sütununda menyu açarı tapılmadı."
          : "Bu tapşırığın sətrində birdən çox menyu açarı tapıldı."
      };
    }

    const trigger = triggers[0];
    if (
      trigger.disabled ||
      trigger.getAttribute("aria-disabled") === "true"
    ) {
      return {
        button: null,
        reason: "Bu tapşırığın əməliyyat menyusu deaktivdir."
      };
    }

    // Open THIS task's menu, then wait for its exact read action.
    trigger.click();
    const buttons = await waitForExactReadButtons(task, 1800);

    if (buttons.length !== 1) {
      const visibleReadLabels = [
        ...document.querySelectorAll('button,[role="button"],[role="menuitem"]')
      ]
        .filter(isVisibleElement)
        .filter(element =>
          /tanış\s*oldum/i.test(normalizedText(element))
        )
        .map(element => ({
          text: normalizedText(element),
          testId: element.getAttribute("data-testid") ||
            element.closest("[data-testid]")?.getAttribute("data-testid") || null,
          role: element.getAttribute("data-role") ||
            element.getAttribute("role") ||
            element.closest("[data-role]")?.getAttribute("data-role") || null
        }));

      return {
        button: null,
        reason: buttons.length === 0
          ? '"Tanış oldum" düyməsi bu tapşırıq menyusunda tapılmadı.'
          : '"Tanış oldum" düyməsi qeyri-müəyyəndir.',
        diagnostics: visibleReadLabels
      };
    }

    const metadata = buttonMetadata(buttons[0]);

    if (
      metadata.text !== SAFETY_POLICY.REQUIRED_READ_BUTTON_TEXT ||
      metadata.disabled
    ) {
      return {
        button: null,
        reason: '"Tanış oldum" düyməsi aktiv deyil.',
        diagnostics: metadata
      };
    }

    return {
      button: buttons[0],
      metadata,
      reason: null
    };
  }

  async function clickReadConfirmationIfPresent() {
    const acceptedLabels = new Set(["qəbul", "qəbul et"]);
    const cancelLabels = new Set(["imtina et", "imtina", "ləğv et"]);

    const getVisibleButtons = root => [
      ...root.querySelectorAll('button,[role="button"],[role="menuitem"]')
    ].filter(element =>
      isVisibleElement(element) &&
      !element.disabled &&
      element.getAttribute("aria-disabled") !== "true"
    );

    const started = Date.now();
    let sawReadDialog = false;
    let lastDiagnostics = null;

    // AVIS renders this as a custom VIS modal rather than always using
    // role=dialog / aria-modal. Locate the accept button and walk upwards
    // until the same smallest container also contains the modal title and
    // the explicit cancel button. This prevents clicking unrelated "Qəbul".
    while (Date.now() - started < 2200) {
      const acceptButtons = getVisibleButtons(document)
        .filter(element =>
          acceptedLabels.has(normalizedText(element).toLocaleLowerCase("az"))
        );

      for (const acceptButton of acceptButtons) {
        let container = acceptButton.parentElement;

        for (let depth = 0; container && depth < 12; depth++, container = container.parentElement) {
          const containerText = normalizedText(container).toLocaleLowerCase("az");
          const buttons = getVisibleButtons(container);

          const cancelButtons = buttons.filter(element =>
            cancelLabels.has(normalizedText(element).toLocaleLowerCase("az"))
          );

          const localAcceptButtons = buttons.filter(element =>
            acceptedLabels.has(normalizedText(element).toLocaleLowerCase("az"))
          );

          const hasReadTitle = containerText.includes("tanış oldum");
          const hasCancel = cancelButtons.length === 1;
          const hasSingleAccept = localAcceptButtons.length === 1 &&
            localAcceptButtons[0] === acceptButton;

          if (hasReadTitle) sawReadDialog = true;

          if (hasReadTitle && hasCancel && hasSingleAccept) {
            const modalSelectors = [
              '[role="dialog"]',
              '[aria-modal="true"]',
              '[class*="modal" i]',
              '[class*="drawer" i]'
            ];

            const modalRoot = container.closest(modalSelectors.join(",")) || container;
            const modalButtons = getVisibleButtons(modalRoot);
            const finalAccepts = modalButtons.filter(element =>
              acceptedLabels.has(normalizedText(element).toLocaleLowerCase("az"))
            );
            const finalCancels = modalButtons.filter(element =>
              cancelLabels.has(normalizedText(element).toLocaleLowerCase("az"))
            );

            if (
              normalizedText(modalRoot).toLocaleLowerCase("az").includes("tanış oldum") &&
              finalAccepts.length === 1 &&
              finalCancels.length === 1 &&
              finalAccepts[0] === acceptButton
            ) {
              const metadata = {
                titleDetected: true,
                acceptText: normalizedText(acceptButton),
                cancelText: normalizedText(finalCancels[0]),
                modalTag: modalRoot.tagName,
                modalTestId: modalRoot.getAttribute("data-testid") || null,
                modalClass: String(modalRoot.className || "").slice(0, 180)
              };

              acceptButton.click();
              await delay(450);

              return {
                required: true,
                clicked: true,
                button: metadata
              };
            }
          }
        }
      }

      lastDiagnostics = {
        visibleAcceptButtons: acceptButtons.map(element => ({
          text: normalizedText(element),
          testId: element.getAttribute("data-testid"),
          role: element.getAttribute("role")
        })),
        sawReadDialog
      };

      await delay(100);
    }

    if (sawReadDialog || lastDiagnostics?.visibleAcceptButtons?.length) {
      return {
        required: true,
        clicked: false,
        reason: '"Tanış oldum" modalında yalnız həmin modalın özünə aid "Qəbul" və "İmtina et" düymələri cütü tapılmadı.',
        diagnostics: lastDiagnostics
      };
    }

    return {
      required: false,
      clicked: false,
      reason: "Tanış oldum təsdiq modalı görünmədi."
    };
  }

  async function preflightTask(task) {
    const info = await getTaskInfoOptional(task);

    if (info.data?.isRead === true) {
      return {
        task,
        eligible: false,
        reason: "Serverdə artıq oxunub.",
        before: info.data
      };
    }

    const action = await locateTaskReadButton(task);

    if (!action.button) {
      return {
        task,
        eligible: false,
        reason: action.reason,
        before: info.data
      };
    }

    return {
      task,
      eligible: true,
      before: info.data,
      buttonMetadata: action.metadata,
      readButtonElement: action.button
    };
  }

  async function processTask(preflight) {
    const task = preflight.task;

    const taskResult = {
      title: task.title,
      taskType: task.taskType,
      documentId: task.documentId,
      taskId: task.taskId,
      readButton: preflight.buttonMetadata,
      before: preflight.before
        ? {
            downloaded: preflight.before.downloaded ?? null,
            isRead: preflight.before.isRead ?? null
          }
        : null,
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
        unverified: 0
      },
      status: "PROCESSING",
      error: null,
      confirmation: null
    };

    log("----------------------------------------");
    log("Sənəd:", task.title);
    log("Task type:", task.taskType);
    log("Task ID:", task.taskId);
    log('"Tanış oldum" düyməsi:', preflight.buttonMetadata);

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
        (a, b) => Number(b?.main === true) - Number(a?.main === true)
      );
      const selected = CONFIG.DOWNLOAD_ALL_ATTACHMENTS
        ? ordered
        : [ordered.find(x => x?.main === true) || ordered[0]].filter(Boolean);

      taskResult.counts.selectedAttachments = selected.length;

      const unique = [];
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
            error: "Qoşmada fileId/id yoxdur."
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
            status: "DUPLICATE_ATTACHMENT_SKIPPED"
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
            status: "CONFIDENTIAL_SKIPPED"
          });
          taskResult.counts.confidentialSkipped++;
          allFilesSucceeded = false;
          continue;
        }

        unique.push({ ...file, fileId: normalizedId, name: fileName });
      }

      for (const file of unique) {
        try {
          const fileUrl = new URL("/api/file-storage/public/v2/file", location.origin);
          fileUrl.searchParams.set("fileId", file.fileId);

          log("Fayl endirilir:", file.name);

          const fileResponse = await apiGet(
            fileUrl.pathname + fileUrl.search,
            "*/*",
            { "X-Task-Id": task.taskId }
          );

          if (!fileResponse.ok) fail("File Storage HTTP " + fileResponse.status);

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
            fileResponse.headers.get("content-disposition")
          );
          const fileName = sanitizeFileName(
            file.name || dispositionName || file.fileId
          );

          const verification = await inspectFile(blob, fileName);

          if (verification.valid === false) {
            fail(
              "Fayl yoxlamadan keçmədi: " +
              (verification.error || verification.signature?.error ||
                verification.type || "INVALID")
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

          taskResult.files.push({
            fileName,
            fileId: file.fileId,
            main: file.main === true,
            contentType,
            size: blob.size,
            verification,
            sha256: bytesToHex(
              await digestBytes(
                new Uint8Array(await blob.arrayBuffer()),
                "SHA-256"
              )
            ),
            status: "DOWNLOAD_TRIGGERED"
          });

          taskResult.counts.downloadTriggered++;
          log("FAYL UĞURLU:", fileName, blob.size, "byte");
        } catch (fileError) {
          taskResult.files.push({
            fileName: file.name,
            fileId: file.fileId,
            status: "FILE_ERROR",
            error: fileError.message
          });
          taskResult.counts.failed++;
          allFilesSucceeded = false;
          warn("FAYL XƏTASI:", file.name, fileError.message);
        }

        await delay(450);
      }

      const incomplete =
        taskResult.counts.failed +
        taskResult.counts.missingFileId +
        taskResult.counts.confidentialSkipped;

      if (!allFilesSucceeded || incomplete > 0) {
        taskResult.status = "DOWNLOAD_INCOMPLETE_READ_NOT_CLICKED";
        taskResult.error =
          "Bütün qoşmalar endirilmədiyi üçün Tanış oldum kliklənmədi.";
        return taskResult;
      }

      // File retrieval can update AVIS asynchronously. Do not acknowledge
      // until the task-info API itself reports downloaded=true.
      const downloadConfirmation = await waitForServerDownloaded(task);
      taskResult.downloadConfirmation = {
        confirmed: downloadConfirmation.confirmed,
        downloaded: downloadConfirmation.data?.downloaded ?? null,
        isRead: downloadConfirmation.data?.isRead ?? null,
        attempts: downloadConfirmation.attempts,
        path: downloadConfirmation.path || null
      };

      if (!downloadConfirmation.confirmed) {
        taskResult.serverDownloadedState =
          downloadConfirmation.data?.downloaded === false
            ? "STILL_FALSE_AFTER_RUN"
            : "SERVER_STATUS_UNKNOWN";
        taskResult.status = "SERVER_DOWNLOAD_NOT_CONFIRMED_READ_NOT_CLICKED";
        taskResult.error =
          "Fayllar brauzerdə endirildi, lakin AVIS serveri downloaded=true təsdiq etmədi. Tanış oldum kliklənmədi.";
        return taskResult;
      }

      taskResult.serverDownloadedState =
        taskResult.before?.downloaded === true
          ? "ALREADY_DOWNLOADED_BEFORE_RUN"
          : "CHANGED_TO_TRUE_DURING_RUN";

      // Prefer the exact button already discovered for this task before
      // downloading. Its menu is normally still open; re-selecting the row
      // here can close the menu and lose the action after successful downloads.
      let readButton = preflight.readButtonElement;
      let readButtonMetadata = isUsableReadButton(readButton)
        ? buttonMetadata(readButton)
        : null;

      if (!readButtonMetadata) {
        log("Əvvəlki düymə DOM-da aktiv deyil; bu bildirişin menyusu yenidən açılır:", task.taskId);
        const refreshedAction = await locateTaskReadButton(task);
        if (!refreshedAction.button || !isUsableReadButton(refreshedAction.button)) {
          taskResult.status = "READ_BUTTON_MISSING_AFTER_DOWNLOAD";
          taskResult.error = refreshedAction.reason ||
            'Yükləmədən sonra aktiv "Tanış oldum" düyməsi tapılmadı.';
          taskResult.readButtonDiagnostics = {
            cachedElementConnected: Boolean(readButton?.isConnected),
            cachedElementVisible: Boolean(readButton && isVisibleElement(readButton)),
            refreshedMetadata: refreshedAction.metadata || null,
            refreshedReason: refreshedAction.reason || null
          };
          return taskResult;
        }
        readButton = refreshedAction.button;
        readButtonMetadata = refreshedAction.metadata;
      }

      taskResult.readButton = readButtonMetadata;
      log('"Tanış oldum" düyməsinə klik edilir:', task.taskId, readButtonMetadata);
      readButton.click();
      await delay(500);

      taskResult.confirmation = await clickReadConfirmationIfPresent();
      log('"Tanış oldum" modalının nəticəsi:', task.taskId, taskResult.confirmation);

      if (taskResult.confirmation.required &&
          !taskResult.confirmation.clicked) {
        taskResult.status = "CONFIRMATION_REQUIRED_NOT_CLICKED";
        taskResult.error = taskResult.confirmation.reason;
        return taskResult;
      }

      const readConfirmation = await waitForServerRead(task);
      const after = readConfirmation;

      taskResult.readConfirmation = {
        confirmed: readConfirmation.confirmed,
        isRead: readConfirmation.data?.isRead ?? null,
        attempts: readConfirmation.attempts,
        path: readConfirmation.path || null
      };

      taskResult.after = after.data ? {
        downloaded: after.data.downloaded ?? null,
        isRead: after.data.isRead ?? null,
        taskStatus: after.data.task?.status ?? null,
        taskType: after.data.task?.type ?? null
      } : null;

      taskResult.status = readConfirmation.confirmed
        ? "MARKED_AS_READ"
        : after.data?.isRead === false
          ? "CLICKED_BUT_SERVER_STILL_UNREAD"
          : "BUTTON_CLICKED_STATUS_UNVERIFIED";

    } catch (error) {
      taskResult.status = "TASK_ERROR";
      taskResult.error = error.message;
      console.error(TAG, "TASK ERROR:", error);
    }

    return taskResult;
  }

  // ------------------------------------------------------------
  // 12. MAIN EXECUTION — STRICTLY SEQUENTIAL INFORMATION NOTICES
  // ------------------------------------------------------------

  log("AVIS V7 BAŞLADI");
  log("Tənzimləmələr:", CONFIG);
  log("SAFETY POLICY:", SAFETY_POLICY);
  log('Hər bildiriş yoxlanılır: menyusunda "Tanış oldum" varsa emal edilir, yoxdursa ötürülür. Menyudakı digər düymələrə toxunulmur.');
  log("Ardıcıllıq: bir bildiriş → bütün fayllar → server downloaded=true → Tanış oldum → Qəbul → server isRead=true → növbəti bildiriş.");
  log("Uyğun bildirişdə xəta olarsa, sonrakı bildirişə keçid dayandırılır.");

  const preflightResults = [];
  let haltedOnTask = null;

  for (const task of tasks) {
    if (processedTasks.has(task.taskId)) continue;
    processedTasks.add(task.taskId);

    let check;
    try {
      check = await preflightTask(task);
    } catch (error) {
      check = {
        task,
        eligible: false,
        reason: "Bildiriş yoxlanarkən xəta: " + error.message,
        before: null
      };
    }

    preflightResults.push(check);

    log(
      "YOXLAMA:",
      task.taskType,
      task.taskId,
      check.eligible ? "TANIS_OLDUM VAR — EMAL EDİLİR" : "SKIP: " + check.reason
    );

    if (!check.eligible) {
      await delay(CONFIG.TASK_DELAY_MS);
      continue;
    }

    // Critical sequencing rule: do not preflight future rows. Finish this
    // notice, including the server-side read confirmation, before touching
    // the next task in the original table order.
    const result = await processTask(check);
    taskResults.push(result);

    log("BİLDİRİŞ NƏTİCƏSİ:", task.title, result.status);

    if (!["MARKED_AS_READ", "ALREADY_READ"].includes(result.status)) {
      haltedOnTask = {
        title: task.title,
        taskType: task.taskType,
        taskId: task.taskId,
        status: result.status,
        error: result.error || null
      };
      warn(
        "ARDICILLIQ DAYANDIRILDI. Bu bildiriş tam oxunmuş kimi təsdiqlənmədiyi üçün növbəti bildirişə keçilmir.",
        haltedOnTask
      );
      break;
    }

    await delay(CONFIG.TASK_DELAY_MS);
  }

  const eligibleCount = preflightResults.filter(x => x.eligible).length;
  const skippedPreflights = preflightResults.filter(x => !x.eligible);

  window.__AVIS_V4_PREFLIGHT__ = {
    scanned: preflightResults.length,
    eligible: eligibleCount,
    skipped: skippedPreflights.length,
    sequential: true,
    haltedOnTask,
    results: preflightResults.map(x => ({
      title: x.task.title,
      taskType: x.task.taskType,
      taskId: x.task.taskId,
      eligible: x.eligible,
      reason: x.reason || null,
      button: x.buttonMetadata || null
    }))
  };

  console.table(window.__AVIS_V4_PREFLIGHT__.results);

  if (eligibleCount === 0) {
    log('Heç bir bildirişin menyusunda "Tanış oldum" düyməsi tapılmadı.');
  }

  // ------------------------------------------------------------
  // 13. FINAL REPORT
  // ------------------------------------------------------------

  const allFiles = taskResults.flatMap(task =>
    task.files.map(file => ({ title: task.title, taskId: task.taskId, ...file }))
  );

  const summary = {
    processedTasks: taskResults.length,
    filesDownloadedTriggered: allFiles.filter(x => x.status === "DOWNLOAD_TRIGGERED").length,
    fileErrors: allFiles.filter(x => x.status === "FILE_ERROR").length,
    missingFileId: allFiles.filter(x => x.status === "MISSING_FILE_ID").length,
    confidentialSkipped: allFiles.filter(x => x.status === "CONFIDENTIAL_SKIPPED").length,
    duplicateSkipped: allFiles.filter(x => x.status === "DUPLICATE_ATTACHMENT_SKIPPED").length,
    markedAsRead: taskResults.filter(x => x.status === "MARKED_AS_READ").length,
    clickedButUnverified: taskResults.filter(x => x.status === "BUTTON_CLICKED_STATUS_UNVERIFIED").length,
    stillUnreadAfterClick: taskResults.filter(x => x.status === "CLICKED_BUT_SERVER_STILL_UNREAD").length,
    readClickNotDone: taskResults.filter(x => x.status === "DOWNLOAD_INCOMPLETE_READ_NOT_CLICKED" || x.status === "READ_BUTTON_MISSING_AFTER_DOWNLOAD").length,
    skippedWithoutReadButton: skippedPreflights.length,
    alreadyDownloadedBeforeRun: taskResults.filter(x => x.serverDownloadedState === "ALREADY_DOWNLOADED_BEFORE_RUN").length,
    serverFlagChangedToTrue: taskResults.filter(x => x.serverDownloadedState === "CHANGED_TO_TRUE_DURING_RUN").length,
    serverFlagStillFalse: taskResults.filter(x => x.serverDownloadedState === "STILL_FALSE_AFTER_RUN").length,
    serverStatusUnknown: taskResults.filter(x => x.serverDownloadedState === "SERVER_STATUS_UNKNOWN").length,
    haltedOnTask: haltedOnTask,
    sequentialProcessing: true
  };

  const run = {
    version: "AVIS V7 — SEQUENTIAL INFORMATION NOTICES / SINGLE TANIS OLDUM ACTION",
    startedAt,
    completedAt: new Date().toISOString(),
    config: { ...CONFIG },
    safety: {
      networkMethodsUsedByScript: ["GET"],
      acknowledgementTriggeredThroughExactUIButton: true,
      menuMayContainOtherActions: true,
      menuMustContainTanisOldum: true,
      strictSequentialProcessing: true,
      waitForServerDownloadedTrue: true,
      waitForServerIsReadTrueBeforeNext: true,
      policyMode: SAFETY_POLICY.MODE,
      taskTypeAllowList: null,
      requiredVisibleButtonText: SAFETY_POLICY.REQUIRED_READ_BUTTON_TEXT,
      perTaskButtonGate: true,
      allAttachmentsBeforeReadClick: true,
      singleActionOnlyGate: false,
      stopQueueOnEligibleTaskFailure: true,
      confirmationOnlyInsideTanisOldumDialog: true,
      attachmentDownloadsEnabled: true,
      markAsReadEnabled: true,
      taskExecutionEnabled: false,
      approvalWorkflowEnabled: false,
      signatureWorkflowEnabled: false,
      otherWorkflowActionsInvoked: false
    },
    summary,
    results: taskResults
  };

  window.documentDownloadResults = taskResults;
  window.__KARG_V3_RUN__ = run; // Backward-compatible alias
  window.__AVIS_V6_RUN__ = run; // Backward-compatible alias
  window.__AVIS_V7_RUN__ = run;

  console.log("");
  console.log("==========================================");
  console.log("AVIS V7 — EMAL TAMAMLANDI");
  console.log("==========================================");

  console.table(taskResults.map(task => ({
    title: task.title,
    documentId: task.documentId,
    taskId: task.taskId,
    beforeDownloaded: task.before?.downloaded,
    afterDownloaded: task.after?.downloaded,
    serverDownloadedState: task.serverDownloadedState,
    isRead: task.isRead,
    downloaded: task.counts.downloadTriggered,
    failed: task.counts.failed,
    confidentialSkipped: task.counts.confidentialSkipped,
    missingFileId: task.counts.missingFileId,
    status: task.status,
    downloadConfirmation: task.downloadConfirmation || null,
    readButton: task.readButton || null,
    confirmation: task.confirmation || null,
    error: task.error || null
  })));

  console.log("========== FILE RESULTS ==========");
  console.table(allFiles.map(file => ({
    title: file.title,
    fileName: file.fileName,
    fileId: file.fileId,
    size: file.size,
    format: file.verification?.type || null,
    integrity: file.verification?.valid ?? null,
    rsaSignature: file.verification?.signature?.rsaSignatureVerified ?? null,
    certKeyMatch: file.verification?.signature?.certificatePublicKeyMatchesRSAKeyValue ?? null,
    status: file.status,
    error: file.error || null
  })));

  console.log("========== SUMMARY ==========");
  console.table([summary]);
  log("Tam hesabat: window.__KARG_V3_RUN__");
  log("Task nəticələri: window.documentDownloadResults");
  log("AVIS V7 işi bitirdi.");

})();
