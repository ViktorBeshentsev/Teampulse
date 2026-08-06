import { afterEach, describe, expect, it, vi } from "vitest";
import { createWorkspace, deleteWorkspace, listWorkspaces, updateWorkspace } from "./workspaces";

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

describe("listWorkspaces", () => {
  it("requests /workspaces", async () => {
    const fetchMock = mockFetchOnce({ json: async () => [] });

    await listWorkspaces();

    expect(fetchMock).toHaveBeenCalledWith("/workspaces");
  });
});

describe("createWorkspace", () => {
  it("posts JSON and returns the parsed workspace", async () => {
    const workspace = { id: "1", name: "TeamPulse", key: "TP" };
    const fetchMock = mockFetchOnce({ json: async () => workspace });

    const result = await createWorkspace({ name: "TeamPulse", key: "TP" });

    expect(fetchMock).toHaveBeenCalledWith("/workspaces", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "TeamPulse", key: "TP" }),
    });
    expect(result).toEqual(workspace);
  });
});

describe("updateWorkspace", () => {
  it("patches the given workspace id", async () => {
    const fetchMock = mockFetchOnce({ json: async () => ({ id: "1", name: "Renamed" }) });

    await updateWorkspace("1", { name: "Renamed" });

    expect(fetchMock).toHaveBeenCalledWith("/workspaces/1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Renamed" }),
    });
  });
});

describe("deleteWorkspace", () => {
  it("sends a DELETE request and resolves with no content on 204", async () => {
    mockFetchOnce({ status: 204 });

    await expect(deleteWorkspace("1")).resolves.toBeUndefined();
  });
});

describe("error handling", () => {
  it("throws when the response is not ok", async () => {
    mockFetchOnce({ ok: false, status: 500 });

    await expect(listWorkspaces()).rejects.toThrow("Request failed with status 500");
  });
});
