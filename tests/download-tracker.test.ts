import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DownloadTracker } from "../src/background/download-tracker";

function fixture(completionTimeoutMs = 1000) {
  const created: ((item: chrome.downloads.DownloadItem) => void)[] = [];
  const changed: ((delta: chrome.downloads.DownloadDelta) => void)[] = [];
  let state = "in_progress";
  const download = vi.fn(async () => 7);
  const search = vi.fn(async () => [{ id: 7, state }]);
  const api = {
    download,
    onCreated: {
      addListener: (listener: (item: chrome.downloads.DownloadItem) => void) =>
        created.push(listener),
    },
    onChanged: {
      addListener: (
        listener: (delta: chrome.downloads.DownloadDelta) => void,
      ) => changed.push(listener),
    },
    search,
  } as unknown as typeof chrome.downloads;
  const tracker = new DownloadTracker(api, 100, completionTimeoutMs);
  const url = "blob:https://avis2.taxes.gov.az/audit-file";
  return {
    tracker,
    download,
    search,
    setState: (value: string) => {
      state = value;
    },
    url,
    created: (value = "in_progress") => {
      state = value;
      for (const listener of created)
        listener({ id: 7, url, state: value } as chrome.downloads.DownloadItem);
    },
    changed: (delta: chrome.downloads.DownloadDelta) => {
      for (const listener of changed) listener(delta);
    },
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("browser download confirmation", () => {
  it("starts a native save with the original basename and waits for its returned ID", async () => {
    const { tracker, url, download, changed } = fixture();
    const ticket = await tracker.start(41, url, "notice.pdf", "document");
    expect(download).toHaveBeenCalledExactlyOnceWith({
      url,
      filename: "notice.pdf",
      conflictAction: "uniquify",
      saveAs: false,
    });
    const waiting = tracker.wait(41, ticket, "document");
    await expect(tracker.wait(41, ticket, "replacement")).rejects.toThrow();
    changed({ id: 7, state: { current: "complete" } });
    await expect(waiting).resolves.toEqual({ id: 7 });
  });

  it("handles native completion events arriving before downloads.download resolves", async () => {
    const { tracker, url, download, created, search } = fixture();
    download.mockImplementationOnce(async () => {
      created("complete");
      return 7;
    });
    const ticket = await tracker.start(41, url, "notice.pdf");
    await expect(tracker.wait(41, ticket)).resolves.toEqual({ id: 7 });
    expect(search).toHaveBeenCalledTimes(1);
  });

  it("confirms the native API ID even if no onCreated event was received", async () => {
    const { tracker, url, setState } = fixture();
    setState("complete");
    const ticket = await tracker.start(41, url, "notice.pdf");
    await expect(tracker.wait(41, ticket)).resolves.toEqual({ id: 7 });
  });

  it("recovers a missed completion event by polling and stops polling after completion", async () => {
    const { tracker, url, setState, search } = fixture(3000);
    const ticket = await tracker.start(41, url, "notice.pdf");
    const waiting = tracker.wait(41, ticket);
    setState("complete");
    await vi.advanceTimersByTimeAsync(1000);
    await expect(waiting).resolves.toEqual({ id: 7 });
    expect(search).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2000);
    expect(search).toHaveBeenCalledTimes(2);
  });

  it("releases the tab's watch when the native API rejects startup", async () => {
    const { tracker, url, download, search } = fixture();
    download.mockRejectedValueOnce(new Error("USER_CANCELED"));
    await expect(tracker.start(41, url, "notice.pdf")).rejects.toThrow(
      "USER_CANCELED",
    );
    expect(search).not.toHaveBeenCalled();
    const next = tracker.prepare(41, url);
    tracker.cancel(41, next);
  });

  it("does not let a replacement document consume a previous document's ticket", async () => {
    const { tracker, url, created } = fixture();
    const ticket = tracker.prepare(41, url, "old-document");
    created("complete");
    await expect(tracker.wait(41, ticket, "new-document")).rejects.toThrow();
    await expect(tracker.wait(41, ticket, "old-document")).resolves.toEqual({
      id: 7,
    });
  });

  it("cleans up pending watches when the tab closes", async () => {
    const { tracker, url } = fixture();
    const ticket = tracker.prepare(41, url);
    const assertion = expect(tracker.wait(41, ticket)).rejects.toThrow();
    tracker.cancelTab(41);
    await assertion;
    const next = tracker.prepare(41, url + "-next");
    tracker.cancel(41, next);
  });

  it("resolves only after the browser reports completion", async () => {
    const { tracker, url, created, changed } = fixture();
    const ticket = tracker.prepare(41, url);
    const waiting = tracker.wait(41, ticket);
    let completed = false;
    void waiting.then(() => {
      completed = true;
    });
    created();
    await Promise.resolve();
    expect(completed).toBe(false);
    changed({ id: 7, state: { current: "complete", previous: "in_progress" } });
    await expect(waiting).resolves.toEqual({ id: 7 });
  });

  it("handles a completed download before the wait message arrives", async () => {
    const { tracker, url, created } = fixture();
    const ticket = tracker.prepare(41, url);
    created("complete");
    await Promise.resolve();
    await expect(tracker.wait(41, ticket)).resolves.toEqual({ id: 7 });
  });

  it("rejects a cancelled download", async () => {
    const { tracker, url, created, changed } = fixture();
    const ticket = tracker.prepare(41, url);
    created();
    const assertion = expect(tracker.wait(41, ticket)).rejects.toThrow(
      "USER_CANCELED",
    );
    changed({
      id: 7,
      error: { current: "USER_CANCELED" },
      state: { current: "interrupted" },
    });
    await assertion;
  });

  it("times out when a link click produces no browser download", async () => {
    const { tracker, url } = fixture();
    const ticket = tracker.prepare(41, url);
    const assertion = expect(tracker.wait(41, ticket)).rejects.toThrow(
      "başlatmadı",
    );
    await vi.advanceTimersByTimeAsync(100);
    await assertion;
  });

  it("bounds the time spent waiting for a started download", async () => {
    const { tracker, url, created } = fixture();
    const ticket = tracker.prepare(41, url);
    created();
    const assertion = expect(tracker.wait(41, ticket)).rejects.toThrow(
      "vaxtı bitdi",
    );
    await vi.advanceTimersByTimeAsync(1000);
    await assertion;
  });

  it("binds tickets to the target tab and accepts only AVIS Blob URLs", async () => {
    const { tracker, url } = fixture();
    expect(() =>
      tracker.prepare(41, "https://example.invalid/document"),
    ).toThrow();
    const ticket = tracker.prepare(41, url);
    await expect(tracker.wait(42, ticket)).rejects.toThrow("tapılmadı");
    expect(() => tracker.prepare(42, url)).toThrow();
    tracker.cancel(41, ticket);
    await expect(tracker.wait(41, ticket)).rejects.toThrow();
  });

  it("expires abandoned tickets without keeping page state indefinitely", async () => {
    const { tracker, url, created } = fixture();
    const ticket = tracker.prepare(41, url);
    created("complete");
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(30_000);
    await expect(tracker.wait(41, ticket)).rejects.toThrow("tapılmadı");
  });
});
