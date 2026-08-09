import { afterEach, describe, expect, it, vi } from "vitest";
import { listWorkspaceMembers } from "./workspace-members";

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

describe("listWorkspaceMembers", () => {
  it("requests a workspace's members", async () => {
    const members = [{ id: "u-1", name: "Alice", email: "alice@example.com", createdAt: "", role: "regular" }];
    const fetchMock = mockFetchOnce({ json: async () => members });

    const result = await listWorkspaceMembers("ws-1");

    expect(fetchMock).toHaveBeenCalledWith("/workspaces/ws-1/members");
    expect(result).toEqual(members);
  });

  it("throws when the response is not ok", async () => {
    mockFetchOnce({ ok: false, status: 404 });

    await expect(listWorkspaceMembers("ws-1")).rejects.toThrow("Request failed with status 404");
  });
});
