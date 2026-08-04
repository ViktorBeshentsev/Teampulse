import { afterEach, describe, expect, it, vi } from "vitest";
import { loadGithubConfig, RestGithubClient } from "./client.js";

function jsonResponse(body: unknown, ok = true, status = 200) {
  return {
    ok,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as Response;
}

describe("loadGithubConfig", () => {
  it("reads the token and repo from env, defaulting the repo", () => {
    const config = loadGithubConfig({ GITHUB_PERSONAL_ACCESS_TOKEN: "tok" } as NodeJS.ProcessEnv);
    expect(config).toEqual({ token: "tok", repo: "ViktorBeshentsevNIX/Teampulse" });
  });

  it("honors an explicit GITHUB_REPO", () => {
    const config = loadGithubConfig({
      GITHUB_PERSONAL_ACCESS_TOKEN: "tok",
      GITHUB_REPO: "owner/repo",
    } as NodeJS.ProcessEnv);
    expect(config.repo).toBe("owner/repo");
  });

  it("throws when the token is missing", () => {
    expect(() => loadGithubConfig({} as NodeJS.ProcessEnv)).toThrow(/GITHUB_PERSONAL_ACCESS_TOKEN/);
  });
});

describe("RestGithubClient", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates an issue and returns its number and url", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ number: 42, html_url: "https://github.com/o/r/issues/42" }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const client = new RestGithubClient({ token: "tok", repo: "o/r" });

    const issue = await client.createIssue({ title: "Write docs", body: "details" });

    expect(issue).toEqual({ number: 42, url: "https://github.com/o/r/issues/42" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.github.com/repos/o/r/issues");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ title: "Write docs", body: "details" });
  });

  it("throws when the GitHub API returns a non-ok response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ message: "bad" }, false, 422)));
    const client = new RestGithubClient({ token: "tok", repo: "o/r" });

    await expect(client.createIssue({ title: "x" })).rejects.toThrow(/422/);
  });

  it("finds a linked open pull request", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse({
          items: [
            { state: "open", html_url: "https://github.com/o/r/pull/7", title: "Fix the thing" },
          ],
        }),
      ),
    );
    const client = new RestGithubClient({ token: "tok", repo: "o/r" });

    const pr = await client.findLinkedPullRequest(42);

    expect(pr).toEqual({ state: "open", url: "https://github.com/o/r/pull/7", title: "Fix the thing" });
  });

  it("reports a merged pull request as merged, not closed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse({
          items: [
            {
              state: "closed",
              html_url: "https://github.com/o/r/pull/7",
              title: "Fix the thing",
              pull_request: { merged_at: "2024-01-01T00:00:00Z" },
            },
          ],
        }),
      ),
    );
    const client = new RestGithubClient({ token: "tok", repo: "o/r" });

    const pr = await client.findLinkedPullRequest(42);

    expect(pr?.state).toBe("merged");
  });

  it("returns null when no linked pull request is found", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ items: [] })));
    const client = new RestGithubClient({ token: "tok", repo: "o/r" });

    expect(await client.findLinkedPullRequest(42)).toBeNull();
  });
});
