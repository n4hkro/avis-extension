import { describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  sendMessage: vi.fn(),
}));
vi.mock("wxt/browser", () => ({
  browser: { runtime: { sendMessage: fixture.sendMessage } },
}));

import { sendRequest } from "../src/shared/messaging";

const status = {
  targetTabId: 41,
  pageUrl: "https://avis2.taxes.gov.az/member/tasks",
  isAvisPage: true,
  isTasksPage: true,
  hasSession: true,
  running: true,
  summary: null,
  error: null,
  runError: null,
  stopRequested: false,
  documentKey: "00000000-0000-4000-8000-000000000041",
  documentId: "document-41",
  runKey: "00000000-0000-4000-8000-000000000042",
};

describe("runtime response boundary", () => {
  it("accepts a valid portal status", async () => {
    fixture.sendMessage.mockResolvedValueOnce({ ok: true, data: status });
    await expect(
      sendRequest({ type: "portal/status", targetTabId: 41 }),
    ).resolves.toMatchObject({ runKey: status.runKey });
  });

  it("rejects malformed service-worker data before UI consumption", async () => {
    fixture.sendMessage.mockResolvedValueOnce({
      ok: true,
      data: { ...status, running: "yes" },
    });
    await expect(
      sendRequest({ type: "portal/status", targetTabId: 41 }),
    ).rejects.toThrow("gözlənilməyən məlumat");
  });

  it("rejects a success envelope with missing data", async () => {
    fixture.sendMessage.mockResolvedValueOnce({ ok: true });
    await expect(sendRequest({ type: "settings/get" })).rejects.toThrow(
      "gözlənilməyən cavab",
    );
  });
});
