import { afterEach, describe, expect, it, vi } from "vitest";
import { createBoard, deleteBoard, listBoards, updateBoard } from "./boards";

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

describe("listBoards", () => {
  it("requests a workspace's boards", async () => {
    const fetchMock = mockFetchOnce({ json: async () => [] });

    await listBoards("ws-1");

    expect(fetchMock).toHaveBeenCalledWith("/workspaces/ws-1/boards");
  });
});

describe("createBoard", () => {
  it("posts JSON to the workspace's boards endpoint", async () => {
    const board = { id: "1", workspaceId: "ws-1", name: "Backlog", position: 1 };
    const fetchMock = mockFetchOnce({ json: async () => board });

    const result = await createBoard("ws-1", { name: "Backlog", type: "backlog" });

    expect(fetchMock).toHaveBeenCalledWith("/workspaces/ws-1/boards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Backlog", type: "backlog" }),
    });
    expect(result).toEqual(board);
  });
});

describe("updateBoard", () => {
  it("patches the given board id", async () => {
    const fetchMock = mockFetchOnce({ json: async () => ({ id: "1", name: "Renamed" }) });

    await updateBoard("1", { name: "Renamed" });

    expect(fetchMock).toHaveBeenCalledWith("/boards/1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Renamed" }),
    });
  });
});

describe("deleteBoard", () => {
  it("sends a DELETE request and resolves with no content on 204", async () => {
    mockFetchOnce({ status: 204 });

    await expect(deleteBoard("1")).resolves.toBeUndefined();
  });
});

describe("error handling", () => {
  it("throws when the response is not ok", async () => {
    mockFetchOnce({ ok: false, status: 500 });

    await expect(listBoards("ws-1")).rejects.toThrow("Request failed with status 500");
  });
});
