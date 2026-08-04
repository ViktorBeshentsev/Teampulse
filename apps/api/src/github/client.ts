const GITHUB_API_BASE = "https://api.github.com";
const DEFAULT_REPO = "ViktorBeshentsevNIX/Teampulse";

export interface GithubIssueResult {
  number: number;
  url: string;
}

export interface GithubPullRequestStatus {
  state: "open" | "closed" | "merged";
  url: string;
  title: string;
}

export interface GithubClient {
  createIssue(input: { title: string; body?: string }): Promise<GithubIssueResult>;
  findLinkedPullRequest(issueNumber: number): Promise<GithubPullRequestStatus | null>;
}

export function loadGithubConfig(env: NodeJS.ProcessEnv = process.env): { token: string; repo: string } {
  const token = env.GITHUB_PERSONAL_ACCESS_TOKEN;
  if (!token) {
    throw new Error("GITHUB_PERSONAL_ACCESS_TOKEN is not set");
  }
  return { token, repo: env.GITHUB_REPO ?? DEFAULT_REPO };
}

export class RestGithubClient implements GithubClient {
  constructor(private readonly config: { token: string; repo: string }) {}

  private async request(path: string, init?: RequestInit): Promise<unknown> {
    const res = await fetch(`${GITHUB_API_BASE}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${this.config.token}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "teampulse-app",
        ...init?.headers,
      },
    });
    if (!res.ok) {
      throw new Error(`GitHub API request failed: ${res.status} ${await res.text()}`);
    }
    return res.json();
  }

  async createIssue(input: { title: string; body?: string }): Promise<GithubIssueResult> {
    const issue = (await this.request(`/repos/${this.config.repo}/issues`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: input.title, body: input.body }),
    })) as { number: number; html_url: string };
    return { number: issue.number, url: issue.html_url };
  }

  async findLinkedPullRequest(issueNumber: number): Promise<GithubPullRequestStatus | null> {
    const query = `repo:${this.config.repo} type:pr ${issueNumber}`;
    const result = (await this.request(`/search/issues?q=${encodeURIComponent(query)}`)) as {
      items: Array<{ state: "open" | "closed"; html_url: string; title: string; pull_request?: { merged_at: string | null } }>;
    };
    const match = result.items[0];
    if (!match) {
      return null;
    }
    return {
      state: match.pull_request?.merged_at ? "merged" : match.state,
      url: match.html_url,
      title: match.title,
    };
  }
}
