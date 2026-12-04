import type { browser } from "wxt/browser";
import { AVIS_ORIGIN } from "@/shared/portal";

type DownloadApi = Pick<
  typeof browser.downloads,
  "onCreated" | "onChanged" | "search"
>;

type Result = { id: number } | { error: string };
interface Watch {
  tabId: number;
  documentId?: string;
  url: string;
  downloadId?: number;
  result: Promise<Result>;
  resolve: (result: Result) => void;
  timer: ReturnType<typeof setTimeout>;
  settled: boolean;
}

/** Observe the browser's completed download, rather than the page's link click. */
export class DownloadTracker {
  private readonly watches = new Map<string, Watch>();

  constructor(
    private readonly api: DownloadApi,
    private readonly startTimeoutMs = 10_000,
    private readonly completionTimeoutMs = 120_000,
  ) {
    api.onCreated.addListener((item) => this.created(item));
    api.onChanged.addListener((delta) => {
      for (const watch of this.watches.values()) {
        if (watch.downloadId !== delta.id) continue;
        if (delta.error || delta.state?.current === "interrupted") {
          this.finish(watch, {
            error: `Endirmə tamamlanmadı: ${delta.error?.current ?? "interrupted"}`,
          });
        } else if (delta.state?.current === "complete") {
          this.finish(watch, { id: delta.id });
        }
      }
    });
  }

  prepare(tabId: number, url: string, documentId?: string): string {
    if (!url.startsWith(`blob:${AVIS_ORIGIN}/`))
      throw new Error("Endirmə URL-i AVIS Blob ünvanı olmalıdır.");
    for (const [ticket, watch] of this.watches)
      if (
        watch.tabId === tabId &&
        documentId &&
        watch.documentId &&
        watch.documentId !== documentId
      )
        this.cancel(tabId, ticket, watch.documentId);
    if (this.watches.size >= 100)
      throw new Error(
        "Endirmə müşahidəsi limiti dolub; bir qədər sonra yenidən başladın.",
      );
    if (
      [...this.watches.values()].some(
        (watch) =>
          (watch.tabId === tabId || watch.url === url) && !watch.settled,
      )
    ) {
      throw new Error("Bu tabda endirmə təsdiqi artıq gözlənilir.");
    }
    const ticket = crypto.randomUUID();
    let resolveResult!: (result: Result) => void;
    const result = new Promise<Result>((resolve) => {
      resolveResult = resolve;
    });
    const watch: Watch = {
      tabId,
      documentId,
      url,
      result,
      resolve: resolveResult,
      settled: false,
      timer: setTimeout(() => {
        this.finish(watch, {
          error: "Brauzer endirməni başlatmadı və ya endirmə bloklandı.",
        });
      }, this.startTimeoutMs),
    };
    this.watches.set(ticket, watch);
    return ticket;
  }

  async wait(
    tabId: number,
    ticket: string,
    documentId?: string,
  ): Promise<{ id: number }> {
    const watch = this.owned(tabId, ticket, documentId);
    try {
      const result = await watch.result;
      if ("error" in result) throw new Error(result.error);
      return result;
    } finally {
      clearTimeout(watch.timer);
      this.watches.delete(ticket);
    }
  }

  cancel(tabId: number, ticket: string, documentId?: string): void {
    const watch = this.owned(tabId, ticket, documentId);
    this.finish(watch, { error: "Endirmə müşahidəsi ləğv edildi." });
    clearTimeout(watch.timer);
    this.watches.delete(ticket);
  }

  cancelTab(tabId: number): void {
    for (const [ticket, watch] of this.watches)
      if (watch.tabId === tabId) this.cancel(tabId, ticket, watch.documentId);
  }

  private owned(tabId: number, ticket: string, documentId?: string): Watch {
    const watch = this.watches.get(ticket);
    if (!watch || watch.tabId !== tabId || watch.documentId !== documentId)
      throw new Error("Endirmə təsdiqi tapılmadı; emalı yenidən başladın.");
    return watch;
  }

  private finish(watch: Watch, result: Result): void {
    if (watch.settled) return;
    watch.settled = true;
    clearTimeout(watch.timer);
    watch.resolve(result);
    // A page may disappear after onCreated but before sending download/wait.
    watch.timer = setTimeout(() => {
      for (const [ticket, current] of this.watches)
        if (current === watch) this.watches.delete(ticket);
    }, 30_000);
  }

  private created(item: chrome.downloads.DownloadItem): void {
    for (const watch of this.watches.values()) {
      if (
        watch.settled ||
        watch.downloadId !== undefined ||
        watch.url !== item.url
      )
        continue;
      watch.downloadId = item.id;
      clearTimeout(watch.timer);
      watch.timer = setTimeout(() => {
        this.finish(watch, { error: "Endirmənin tamamlanma vaxtı bitdi." });
      }, this.completionTimeoutMs);
      // The download may already have completed before onCreated was handled.
      void this.api.search({ id: item.id }).then(
        (items) => {
          const current = items[0];
          if (current?.state === "complete")
            this.finish(watch, { id: item.id });
          else if (!current || current.state === "interrupted")
            this.finish(watch, { error: "Endirmə tamamlanmadı." });
        },
        () =>
          this.finish(watch, {
            error: "Brauzer endirməsinin vəziyyəti oxunmadı.",
          }),
      );
    }
  }
}
