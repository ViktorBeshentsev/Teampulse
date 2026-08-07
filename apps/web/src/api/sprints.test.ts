import { afterEach, describe, expect, it, vi } from "vitest";
import { getSprintByBoard, listSprints, updateSprintStatus } from "./sprints";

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

describe("listSprints", () => {
  it("requests a workspace's sprints", async () => {
    const fetchMock = mockFetchOnce({ json: async () => [] });

    await listSprints("ws-1");

    expect(fetchMock).toHaveBeenCalledWith("/workspaces/ws-1/sprints");
  });
});

describe("getSprintByBoard", () => {
  it("requests a board's sprint", async () => {
    const sprint = { id: "1", boardId: "board-1", code: "2026Q1S1" };
    const fetchMock = mockFetchOnce({ json: async () => sprint });

    const result = await getSprintByBoard("board-1");

    expect(fetchMock).toHaveBeenCalledWith("/boards/board-1/sprint");
    expect(result).toEqual(sprint);
  });
});

describe("updateSprintStatus", () => {
  it("patches the given sprint id", async () => {
    const fetchMock = mockFetchOnce({ json: async () => ({ id: "1", status: "active" }) });

    await updateSprintStatus("1", { status: "active" });

    expect(fetchMock).toHaveBeenCalledWith("/sprints/1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "active" }),
    });
  });
});

describe("error handling", () => {
  it("throws when the response is not ok", async () => {
    mockFetchOnce({ ok: false, status: 500 });

    await expect(listSprints("ws-1")).rejects.toThrow("Request failed with status 500");
  });
});
