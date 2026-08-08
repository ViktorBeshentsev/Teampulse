import { afterEach, describe, expect, it, vi } from "vitest";
import { acceptInvitation, deferInvitation, getUserWorkspaces, inviteToWorkspace, revokeWorkspaceAccess } from "./invitations";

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

describe("inviteToWorkspace", () => {
  it("posts the invited user's id to the workspace's invitations endpoint", async () => {
    const fetchMock = mockFetchOnce({ status: 201, json: async () => ({ id: "inv-1" }) });

    await inviteToWorkspace("workspace-1", { userId: "user-1" });

    expect(fetchMock).toHaveBeenCalledWith("/workspaces/workspace-1/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: "user-1" }),
    });
  });
});

describe("acceptInvitation", () => {
  it("posts to the invitation's accept endpoint", async () => {
    const fetchMock = mockFetchOnce({ json: async () => ({ id: "inv-1", acceptedAt: "now" }) });

    await acceptInvitation("inv-1");

    expect(fetchMock).toHaveBeenCalledWith("/invitations/inv-1/accept", { method: "POST" });
  });
});

describe("deferInvitation", () => {
  it("posts to the invitation's defer endpoint", async () => {
    const fetchMock = mockFetchOnce({ json: async () => ({ id: "inv-1", promptedAt: "now" }) });

    await deferInvitation("inv-1");

    expect(fetchMock).toHaveBeenCalledWith("/invitations/inv-1/defer", { method: "POST" });
  });
});

describe("getUserWorkspaces", () => {
  it("requests the user's workspaces endpoint", async () => {
    const fetchMock = mockFetchOnce({ json: async () => [] });

    await getUserWorkspaces("user-1");

    expect(fetchMock).toHaveBeenCalledWith("/users/user-1/workspaces");
  });
});

describe("revokeWorkspaceAccess", () => {
  it("sends a DELETE request to the workspace member endpoint", async () => {
    const fetchMock = mockFetchOnce({ status: 204 });

    await revokeWorkspaceAccess("workspace-1", "user-1");

    expect(fetchMock).toHaveBeenCalledWith("/workspaces/workspace-1/members/user-1", { method: "DELETE" });
  });
});

describe("error handling", () => {
  it("throws when the response is not ok", async () => {
    mockFetchOnce({ ok: false, status: 409 });

    await expect(inviteToWorkspace("workspace-1", { userId: "user-1" })).rejects.toThrow(
      "Request failed with status 409",
    );
  });
});
