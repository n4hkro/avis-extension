import type { browser } from "wxt/browser";
import { AVIS_ORIGIN } from "@/shared/portal";

type DownloadApi = Pick<
  typeof browser.downloads,
  "download" | "onCreated" | "onChanged" | "search" | "cancel"
>;

type Result = { id: number; fileName?: string } | { error: string };
interface Watch {
  tabId: number;
  documentId?: string;
  url: string;
  downloadId?: number;
  requestedName?: string;
  expectedSize?: number;
  result: Promise<Result>;
  resolve: (result: Result) => void;
  timer: ReturnType<typeof setTimeout>;
  pollTimer?: ReturnType<typeof setInterval>;
  checking?: boolean;
  recheck?: boolean;
  settled: boolean;
}

/** Start and confirm browser downloads, binding each ticket to its AVIS document. */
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
          // A delta is not the final DownloadItem: filename/size may have
          // changed. Query the browser before acknowledging completion.
          this.check(watch, delta.id);
        }
      }
    });
  }

  async start(
    tabId: number,
    url: string,
    fileName: string,
    documentId?: string,
    expectedSize?: number,
  ): Promise<string> {
    // Register before calling the API: onCreated/onChanged can arrive before
    // downloads.download resolves, including an already completed Blob save.
    const ticket = this.prepare(tabId, url, documentId);
    const watch = this.owned(tabId, ticket, documentId);
    watch.requestedName = fileName;
    watch.expectedSize = expectedSize;
    try {
      const id = await this.api.download({
        url,
        filename: fileName,
        conflictAction: "uniquify",
        saveAs: false,
      });
      if (!Number.isSafeInteger(id) || id < 0)
        throw new Error("Brauzer endirmə identifikatorunu qaytarmadı.");
      if (
        this.watches.get(ticket) !== watch ||
        (watch.settled && "error" in (await watch.result))
      ) {
        void this.api.cancel(id).catch(() => {});
        throw new Error("Endirmə müşahidəsi artıq aktiv deyil.");
      }
      if (watch.downloadId !== undefined && watch.downloadId !== id)
        throw new Error("Endirmə identifikatorları uyğun deyil.");
      // Also bind by the API's ID if onCreated was missed or its URL changed.
      this.observe(watch, id);
      return ticket;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.finish(watch, { error: message });
      clearTimeout(watch.timer);
      this.watches.delete(ticket);
      throw new Error(`Brauzer endirməni başlada bilmədi: ${message}`);
    }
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
  ): Promise<{ id: number; fileName?: string }> {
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

  cancelUrl(tabId: number, url: string, documentId?: string): void {
    for (const [ticket, watch] of this.watches)
      if (
        watch.tabId === tabId &&
        watch.documentId === documentId &&
        watch.url === url
      )
        this.cancel(tabId, ticket, documentId);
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
    if ("error" in result && watch.downloadId !== undefined)
      void this.api.cancel(watch.downloadId).catch(() => {});
    clearTimeout(watch.timer);
    clearInterval(watch.pollTimer);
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
      this.observe(watch, item.id);
    }
  }

  private observe(watch: Watch, id: number): void {
    if (watch.settled || watch.downloadId !== undefined) return;
    watch.downloadId = id;
    clearTimeout(watch.timer);
    watch.timer = setTimeout(() => {
      this.finish(watch, { error: "Endirmənin tamamlanma vaxtı bitdi." });
    }, this.completionTimeoutMs);
    // Polling recovers missed events and the extension API calls keep an MV3
    // worker alive while its bounded download confirmation is still pending.
    watch.pollTimer = setInterval(() => this.check(watch, id), 1000);
    this.check(watch, id);
  }

  private check(watch: Watch, id: number): void {
    if (watch.settled) return;
    if (watch.checking) {
      watch.recheck = true;
      return;
    }
    watch.checking = true;
    void this.api
      .search({ id })
      .then(
        (items) => {
          const current = items[0];
          if (current?.state === "complete") {
            const fileName = current.filename?.split(/[\\/]/).at(-1);
            const suffix = (name: string) =>
              /\.[^.]+$/.exec(name)?.[0]?.toLowerCase() ?? "";
            if (
              watch.requestedName &&
              (!fileName || suffix(fileName) !== suffix(watch.requestedName))
            )
              this.finish(watch, {
                error:
                  "Brauzer faylın sonluğunu dəyişdi və ya son fayl adını təsdiqləmədi.",
              });
            else if (
              current.exists === false ||
              (watch.expectedSize !== undefined &&
                (current.fileSize !== watch.expectedSize ||
                  current.bytesReceived !== watch.expectedSize))
            )
              this.finish(watch, {
                error:
                  "Brauzerdə saxlanan faylın ölçüsü/mövcudluğu təsdiqlənmədi.",
              });
            else this.finish(watch, { id, ...(fileName ? { fileName } : {}) });
          } else if (!current || current.state === "interrupted")
            this.finish(watch, {
              error: `Endirmə tamamlanmadı: ${current?.error ?? "interrupted"}`,
            });
        },
        () =>
          this.finish(watch, {
            error: "Brauzer endirməsinin vəziyyəti oxunmadı.",
          }),
      )
      .finally(() => {
        watch.checking = false;
        if (watch.recheck) {
          watch.recheck = false;
          this.check(watch, id);
        }
      });
  }
}
