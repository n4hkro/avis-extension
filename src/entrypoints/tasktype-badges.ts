import type * as Engine from "@/features/task-processing/engine-types";

export default defineUnlistedScript(() => {
  (() => {
    "use strict";
    const KEY = "__AVIS_TASKTYPE_BADGES_V1__";
    if (window[KEY]) {
      window[KEY].scan();
      return;
    }
    const STYLE_ID = "avis-tasktype-badge-style";
    const BADGE_CLASS = "avis-tasktype-badge";
    let queued = false;
    let observer: MutationObserver | null = null;
    let refreshTimer: ReturnType<typeof setInterval> | null = null;

    function isTaskKey(key: unknown): key is string {
      if (typeof key !== "string") return false;
      const parts = key.split("#");
      return (
        parts.length === 4 &&
        /^[A-Za-z][A-Za-z0-9_-]*$/.test(parts[0]!) &&
        parts.slice(1, 3).every((part) => part !== "." && part !== "..") &&
        parts.every(
          (part) =>
            part.trim() === part &&
            part.length > 0 &&
            !/[\u0000-\u001F\u007F]/.test(part),
        )
      );
    }

    function reactKeys(element: HTMLElement) {
      const found: string[] = [];
      const fromProps = (props: Engine.ReactRowProps | null | undefined) =>
        [props?.["data-row-key"], props?.rowKey, props?.recordKey].filter(
          isTaskKey,
        );
      const hostKeys = Object.keys(element || {})
        .filter((key) => key.startsWith("__reactProps$"))
        .flatMap((key) =>
          fromProps(
            (element as unknown as Record<string, Engine.ReactRowProps>)[key],
          ),
        );
      if (hostKeys.length) return [...new Set(hostKeys)];
      for (const key of Object.keys(element || {})) {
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
            break;
          }
        }
      }
      return [...new Set(found)];
    }

    function extractKey(element: HTMLElement) {
      const ancestors: HTMLElement[] = [];
      const row = element.closest<HTMLElement>("tr,[role='row']");
      if (row?.hasAttribute("data-row-key")) {
        const key = row.getAttribute("data-row-key");
        return isTaskKey(key) ? key : null;
      }
      const rowKeys = row ? reactKeys(row) : [];
      if (rowKeys.length) {
        const identities = new Set(
          rowKeys.map((key) => key.split("#").slice(0, 3).join("#")),
        );
        return identities.size === 1 ? rowKeys[0]! : null;
      }
      let current: HTMLElement | null = element;
      for (
        let depth = 0;
        current && depth < 5;
        depth++, current = current.parentElement
      )
        ancestors.push(current);
      for (const ancestor of ancestors) {
        if (ancestor.hasAttribute("data-row-key")) {
          const key = ancestor.getAttribute("data-row-key");
          return isTaskKey(key) ? key : null;
        }
      }
      for (const ancestor of ancestors) {
        const keys = reactKeys(ancestor);
        const identities = new Set(
          keys.map((key) => key.split("#").slice(0, 3).join("#")),
        );
        if (identities.size > 1) return null;
        if (keys.length) return keys[0]!;
      }
      return null;
    }

    function isSelectionCell(cell: HTMLElement) {
      const role = String(cell.getAttribute?.("role") || "").toLowerCase();
      const className =
        typeof cell.className === "string" ? cell.className : "";
      const selectionClass =
        /(?:^|\s)(?:(?:vis|ant)-table-selection-column|selection-cell|select-cell)(?:\s|$)/i.test(
          className,
        );
      const control = cell.querySelector?.(
        'input[type="checkbox"],input[type="radio"],[role="checkbox"],[role="radio"]',
      );
      const text = String(cell.innerText || cell.textContent || "")
        .replace(/\s+/g, "")
        .trim();
      return (
        role === "checkbox" ||
        role === "radio" ||
        selectionClass ||
        Boolean(control && !text)
      );
    }

    function rowHost(element: HTMLElement) {
      const row =
        element.closest?.<HTMLElement>("tr,[role='row']") ||
        element.closest?.<HTMLElement>("[data-row-key]") ||
        element;
      let cells: HTMLElement[] = [];
      if (row.matches?.("tr")) {
        cells = ([...row.children] as HTMLElement[]).filter(
          (child) => child.tagName === "TD" || child.tagName === "TH",
        );
      } else if (row.matches?.("[role='row']")) {
        cells = ([...row.children] as HTMLElement[]).filter((child) => {
          const role = String(child.getAttribute?.("role") || "").toLowerCase();
          return role === "gridcell" || role === "cell" || role === "rowheader";
        });
      }
      const usable = cells.filter((cell) => !isSelectionCell(cell));
      return (
        usable.find((cell) =>
          String(cell.innerText || cell.textContent || "").trim(),
        ) ||
        usable[0] ||
        cells[0] ||
        row
      );
    }

    function ensureStyle() {
      if (document.getElementById(STYLE_ID)) return;
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent =
        "." +
        BADGE_CLASS +
        "{display:inline-block!important;margin:0 7px 0 0!important;padding:0!important;border:0!important;background:transparent!important;color:#168247!important;font:600 9px/1.2 Arial,sans-serif!important;letter-spacing:.18px!important;text-transform:lowercase!important;white-space:nowrap!important;vertical-align:middle!important;pointer-events:none!important;}";
      (document.head || document.documentElement).appendChild(style);
    }

    function decorate(element: HTMLElement, key: string) {
      const taskType = key.split("#")[0]!;
      if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(taskType)) return;
      const host = rowHost(element);
      if (!host) return;
      let badge = ([...host.children] as HTMLElement[]).find((child) =>
        child.classList?.contains(BADGE_CLASS),
      );
      if (!badge) {
        badge = document.createElement("span");
        badge.className = BADGE_CLASS;
        badge.setAttribute("aria-hidden", "true");
        badge.setAttribute("data-avis-tasktype-badge", "true");
        host.insertBefore(badge, host.firstChild);
      }
      const value = taskType.toLowerCase();
      if (badge.textContent !== value) badge.textContent = value;
      badge.dataset.tasktype = taskType;
      return badge;
    }

    function isVisible(element: HTMLElement): boolean {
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

    function scan() {
      ensureStyle();
      const selector = "[data-row-key],tr,[role='row'],[data-testid^='row-']";
      // Use the same captured primary-table boundary as the processing queue.
      const taskTables = [
        ...document.querySelectorAll<HTMLElement>('[data-testid="task-table"]'),
      ];
      const visibleTables = taskTables.filter(isVisible);
      const taskTable = visibleTables.length === 1 ? visibleTables[0] : null;
      const capturedTable = taskTable?.classList.contains("vis-table");
      const taskBodies =
        taskTable && capturedTable
          ? [
              ...taskTable.querySelectorAll<HTMLElement>(
                ".vis-table-body,.vis-table-content",
              ),
            ].filter(
              (region) =>
                region.closest(".vis-table") === taskTable && isVisible(region),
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
          isVisible(table),
      );
      const dataTable = dataTables.length === 1 ? dataTables[0]! : null;
      const incompleteData =
        capturedTable &&
        (taskBodies.length !== 1 || !dataTable || !dataTable.tBodies.length);
      const elements =
        (taskTables.length && !taskTable) || incompleteData
          ? []
          : [
              ...(
                taskBody ??
                taskTable ??
                document
              ).querySelectorAll<HTMLElement>(selector),
            ];
      const activeBadges = new Set<HTMLElement>();
      for (const element of elements) {
        if (dataTable && element.closest("table") !== dataTable) continue;
        if (dataTable) {
          const section = element.closest("tr")?.parentElement;
          if (
            section?.tagName !== "TBODY" ||
            section.parentElement !== dataTable
          )
            continue;
        }
        if (taskTable && !isVisible(element)) continue;
        const enclosingRow = element
          .closest("tr,[role='row']")
          ?.parentElement?.closest("tr,[role='row']");
        if (taskTable && enclosingRow && taskTable.contains(enclosingRow))
          continue;
        const key = extractKey(element);
        if (!key) continue;
        const badge = decorate(element, key);
        if (badge) activeBadges.add(badge);
      }
      for (const badge of document.querySelectorAll<HTMLElement>(
        `.${BADGE_CLASS}`,
      ))
        if (!activeBadges.has(badge)) badge.remove();
    }

    function scheduleScan() {
      if (queued || !observer) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        if (observer) scan();
      });
    }

    function start() {
      if (!document.documentElement || observer) return;
      scan();
      observer = new MutationObserver(scheduleScan);
      observer.observe(document.documentElement, {
        childList: true,
        characterData: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["data-row-key"],
      });
      // React may recycle a row by changing only its JS props, with no DOM event.
      refreshTimer = setInterval(scheduleScan, 1000);
    }

    const api = {
      scan,
      disconnect() {
        observer?.disconnect();
        observer = null;
        if (refreshTimer !== null) clearInterval(refreshTimer);
        refreshTimer = null;
      },
    };
    Object.defineProperty(window, KEY, { value: api, configurable: false });
    if (document.readyState === "loading")
      document.addEventListener("DOMContentLoaded", start, { once: true });
    else start();
  })();
});
