import { afterEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => {
  const listeners: ((
    message: unknown,
    sender: chrome.runtime.MessageSender,
    reply: (response: unknown) => void,
  ) => boolean)[] = [];
  const clicks: ((tab: chrome.tabs.Tab) => void)[] = [];
  const created: ((item: chrome.downloads.DownloadItem) => void)[] = [];
  const api = {
    action: undefined,
    browserAction: {
      onClicked: {
        addListener: (listener: (tab: chrome.tabs.Tab) => void) =>
          clicks.push(listener),
      },
    },
    runtime: {
      id: "avis-test",
      getURL: (path: string) => "moz-extension://avis-test" + path,
      onMessage: {
        addListener: (listener: (typeof listeners)[number]) =>
          listeners.push(listener),
      },
    },
    storage: { local: { get: async () => ({}), set: async () => {} } },
    tabs: { onRemoved: { addListener: vi.fn() } },
    downloads: {
      cancel: vi.fn(async () => {}),
      download: vi.fn(async () => 7),
      onCreated: {
        addListener: (
          listener: (item: chrome.downloads.DownloadItem) => void,
        ) => created.push(listener),
      },
      onChanged: { addListener: () => {} },
      search: vi.fn(async () => [
        { id: 7, state: "complete", filename: "C:\\Downloads\\notice.pdf" },
      ]),
    },
  };
  return { listeners, clicks, created, api };
});
vi.mock("wxt/browser", () => ({ browser: fixture.api }));
afterEach(() => vi.unstubAllGlobals());

describe("Firefox MV2 background and message boundary", () => {
  it("registers messages using browserAction and accepts only panel senders (8, 9, 22)", async () => {
    vi.stubGlobal("defineBackground", (main: () => void) => main());
    const chromeSearch = vi.fn(
      (_query: unknown, callback?: (items: unknown[]) => void) => {
        callback?.([{ id: 7, state: "complete" }]);
      },
    );
    const chromeDownload = vi.fn(
      (_options: unknown, callback?: (id: number) => void) => callback?.(7),
    );
    vi.stubGlobal("chrome", {
      ...fixture.api,
      downloads: {
        ...fixture.api.downloads,
        search: chromeSearch,
        download: chromeDownload,
      },
    });
    await import("../src/entrypoints/background");
    expect(fixture.clicks).toHaveLength(1);
    expect(fixture.listeners).toHaveLength(1);
    const listener = fixture.listeners[0];
    if (!listener) throw new Error("No background listener");
    const request = (message: unknown, path: string) =>
      new Promise<{ ok: boolean }>((resolve) => {
        listener(
          message,
          { id: "avis-test", url: "moz-extension://avis-test" + path },
          (response) => resolve(response as { ok: boolean }),
        );
      });
    await expect(
      request({ type: "settings/get" }, "/popup.html"),
    ).resolves.toMatchObject({ ok: true });
    await expect(
      request({ type: "settings/get" }, "/dashboard.html?targetTabId=41"),
    ).resolves.toMatchObject({ ok: true });
    await expect(
      request({ type: "settings/get" }, "/popup.html.evil"),
    ).resolves.toMatchObject({ ok: false });
    const downloadSender = {
      id: "avis-test",
      url: "https://avis2.taxes.gov.az/member/tasks",
      tab: { id: 41 },
      frameId: 0,
      documentId: "original-document",
    } as chrome.runtime.MessageSender;
    const downloadMessage = (message: unknown, sender = downloadSender) =>
      new Promise<{ ok: boolean; data: { ticket?: string; id?: number } }>(
        (resolve) => {
          listener(message, sender, (response) =>
            resolve(
              response as {
                ok: boolean;
                data: { ticket?: string; id?: number };
              },
            ),
          );
        },
      );
    const url = "blob:https://avis2.taxes.gov.az/firefox-test";
    await expect(
      downloadMessage(
        {
          type: "download/prepare",
          url: "blob:https://avis2.taxes.gov.az/subframe",
          fileName: "notice.pdf",
        },
        { ...downloadSender, frameId: 1 },
      ),
    ).resolves.toMatchObject({ ok: false });
    const prepared = await downloadMessage({
      type: "download/prepare",
      url,
      fileName: "notice.pdf",
    });
    expect(prepared.ok).toBe(true);
    const waiting = downloadMessage({
      type: "download/wait",
      ticket: prepared.data.ticket,
    });
    for (const created of fixture.created)
      created({
        id: 7,
        url,
        state: "complete",
      } as chrome.downloads.DownloadItem);
    await expect(waiting).resolves.toMatchObject({ ok: true, data: { id: 7 } });
    expect(fixture.api.downloads.search).toHaveBeenCalledWith({ id: 7 });
    expect(chromeSearch).not.toHaveBeenCalled();
    const native = await downloadMessage({
      type: "download/start",
      url: "blob:https://avis2.taxes.gov.az/native-firefox-test",
      fileName: "native.pdf",
    });
    expect(native.ok).toBe(true);
    await expect(
      downloadMessage({ type: "download/wait", ticket: native.data.ticket }),
    ).resolves.toMatchObject({ ok: true, data: { id: 7 } });
    expect(fixture.api.downloads.download).toHaveBeenCalledExactlyOnceWith({
      url: "blob:https://avis2.taxes.gov.az/native-firefox-test",
      filename: "native.pdf",
      conflictAction: "uniquify",
      saveAs: false,
    });
    expect(chromeDownload).not.toHaveBeenCalled();
    const spaPrepared = await downloadMessage(
      {
        type: "download/prepare",
        url: "blob:https://avis2.taxes.gov.az/spa",
        fileName: "notice.pdf",
      },
      { ...downloadSender, url: "https://avis2.taxes.gov.az/member/home" },
    );
    expect(spaPrepared.ok).toBe(true);
    await expect(
      downloadMessage(
        { type: "download/wait", ticket: spaPrepared.data.ticket },
        { ...downloadSender, documentId: "replacement-document" },
      ),
    ).resolves.toMatchObject({ ok: false });
    await expect(
      downloadMessage(
        { type: "download/cancel", ticket: spaPrepared.data.ticket },
        { ...downloadSender, url: "https://avis2.taxes.gov.az/member/home" },
      ),
    ).resolves.toMatchObject({ ok: true });
    await expect(
      request({ type: "portal/start", targetTabId: -1 }, "/popup.html"),
    ).resolves.toMatchObject({ ok: false });
    await expect(
      request(
        {
          type: "download/prepare",
          url: "blob:https://avis2.taxes.gov.az/audit",
          fileName: "document.pdf",
        },
        "/popup.html",
      ),
    ).resolves.toMatchObject({ ok: false });
  });
});
