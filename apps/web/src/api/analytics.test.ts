import { afterEach, describe, expect, it, vi } from "vitest";
import { getAnalytics, getAnalyticsExportUrl } from "./analytics";

function mockFetchOnce(response: Partial<Response>) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => undefined,
    ...response,
  } as Response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getAnalytics", () => {
  it("requests /workspaces/:id/analytics", async () => {
    const fetchMock = mockFetchOnce({ json: async () => ({ workspaceId: "ws-1" }) });

    await getAnalytics("ws-1");

    expect(fetchMock).toHaveBeenCalledWith("/workspaces/ws-1/analytics");
  });

  it("throws when the response is not ok", async () => {
    mockFetchOnce({ ok: false, status: 404 });

    await expect(getAnalytics("ws-1")).rejects.toThrow("Request failed with status 404");
  });
});

describe("getAnalyticsExportUrl", () => {
  it("builds an xlsx export URL", () => {
    expect(getAnalyticsExportUrl("ws-1", "xlsx")).toBe("/workspaces/ws-1/analytics/export?format=xlsx");
  });

  it("builds a pdf export URL", () => {
    expect(getAnalyticsExportUrl("ws-1", "pdf")).toBe("/workspaces/ws-1/analytics/export?format=pdf");
  });
});
