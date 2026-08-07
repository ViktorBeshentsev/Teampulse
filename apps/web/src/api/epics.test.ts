import { afterEach, describe, expect, it, vi } from "vitest";
import { createEpic, listEpics } from "./epics";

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

describe("listEpics", () => {
  it("requests a workspace's epics", async () => {
    const fetchMock = mockFetchOnce({ json: async () => [] });

    await listEpics("ws-1");

    expect(fetchMock).toHaveBeenCalledWith("/workspaces/ws-1/epics");
  });
});

describe("createEpic", () => {
  it("posts JSON to the workspace's epics endpoint", async () => {
    const epic = { id: "1", workspaceId: "ws-1", key: "TP-E1", title: "Redesign onboarding", isEpic: true };
    const fetchMock = mockFetchOnce({ json: async () => epic });

    const result = await createEpic("ws-1", { title: "Redesign onboarding" });

    expect(fetchMock).toHaveBeenCalledWith("/workspaces/ws-1/epics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Redesign onboarding" }),
    });
    expect(result).toEqual(epic);
  });
});

describe("error handling", () => {
  it("throws when the response is not ok", async () => {
    mockFetchOnce({ ok: false, status: 500 });

    await expect(listEpics("ws-1")).rejects.toThrow("Request failed with status 500");
  });
});
