import { afterEach, describe, expect, it, vi } from "vitest";
import { createGithubIssue, getGithubPrStatus } from "./github";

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

describe("createGithubIssue", () => {
  it("posts to /tasks/:id/github-issue and returns the updated task", async () => {
    const task = { id: "1", githubIssueNumber: 42 };
    const fetchMock = mockFetchOnce({ json: async () => task });

    const result = await createGithubIssue("1");

    expect(fetchMock).toHaveBeenCalledWith("/tasks/1/github-issue", { method: "POST" });
    expect(result).toEqual(task);
  });

  it("throws when the response is not ok", async () => {
    mockFetchOnce({ ok: false, status: 409 });

    await expect(createGithubIssue("1")).rejects.toThrow("Request failed with status 409");
  });
});

describe("getGithubPrStatus", () => {
  it("gets /tasks/:id/github-pr and returns the parsed status", async () => {
    const status = { state: "open", url: "https://github.com/o/r/pull/7", title: "Fix" };
    const fetchMock = mockFetchOnce({ json: async () => status });

    const result = await getGithubPrStatus("1");

    expect(fetchMock).toHaveBeenCalledWith("/tasks/1/github-pr");
    expect(result).toEqual(status);
  });

  it("returns null when there is no linked pull request", async () => {
    mockFetchOnce({ json: async () => null });

    expect(await getGithubPrStatus("1")).toBeNull();
  });
});
