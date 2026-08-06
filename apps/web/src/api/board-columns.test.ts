import { afterEach, describe, expect, it, vi } from "vitest";
import { createBoardColumn, deleteBoardColumn, listBoardColumns, updateBoardColumn } from "./board-columns";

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

describe("listBoardColumns", () => {
  it("requests a board's columns", async () => {
    const fetchMock = mockFetchOnce({ json: async () => [] });

    await listBoardColumns("board-1");

    expect(fetchMock).toHaveBeenCalledWith("/boards/board-1/columns");
  });
});

describe("createBoardColumn", () => {
  it("posts JSON to the board's columns endpoint", async () => {
    const column = { id: "1", boardId: "board-1", label: "Blocked", position: 4 };
    const fetchMock = mockFetchOnce({ json: async () => column });

    const result = await createBoardColumn("board-1", { label: "Blocked" });

    expect(fetchMock).toHaveBeenCalledWith("/boards/board-1/columns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: "Blocked" }),
    });
    expect(result).toEqual(column);
  });
});

describe("updateBoardColumn", () => {
  it("patches the given column id", async () => {
    const fetchMock = mockFetchOnce({ json: async () => ({ id: "1", label: "Renamed" }) });

    await updateBoardColumn("1", { label: "Renamed" });

    expect(fetchMock).toHaveBeenCalledWith("/board-columns/1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: "Renamed" }),
    });
  });
});

describe("deleteBoardColumn", () => {
  it("sends a DELETE request and resolves with no content on 204", async () => {
    mockFetchOnce({ status: 204 });

    await expect(deleteBoardColumn("1")).resolves.toBeUndefined();
  });
});

describe("error handling", () => {
  it("throws when the response is not ok", async () => {
    mockFetchOnce({ ok: false, status: 500 });

    await expect(listBoardColumns("board-1")).rejects.toThrow("Request failed with status 500");
  });
});
