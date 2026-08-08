import { afterEach, describe, expect, it, vi } from "vitest";
import { listNotifications, markAllNotificationsRead, markNotificationRead } from "./notifications";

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

describe("listNotifications", () => {
  it("requests /notifications", async () => {
    const fetchMock = mockFetchOnce({ json: async () => [] });

    await listNotifications();

    expect(fetchMock).toHaveBeenCalledWith("/notifications");
  });
});

describe("markNotificationRead", () => {
  it("patches the given notification's read endpoint", async () => {
    const fetchMock = mockFetchOnce({ json: async () => ({ id: "n-1", readAt: "now" }) });

    await markNotificationRead("n-1");

    expect(fetchMock).toHaveBeenCalledWith("/notifications/n-1/read", { method: "PATCH" });
  });
});

describe("markAllNotificationsRead", () => {
  it("posts to the read-all endpoint", async () => {
    const fetchMock = mockFetchOnce({ json: async () => ({ success: true }) });

    await markAllNotificationsRead();

    expect(fetchMock).toHaveBeenCalledWith("/notifications/read-all", { method: "POST" });
  });
});

describe("error handling", () => {
  it("throws when the response is not ok", async () => {
    mockFetchOnce({ ok: false, status: 500 });

    await expect(listNotifications()).rejects.toThrow("Request failed with status 500");
  });
});
