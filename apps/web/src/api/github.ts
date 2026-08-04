import type { Task } from "@teampulse/shared";

export interface PullRequestStatus {
  state: "open" | "closed" | "merged";
  url: string;
  title: string;
}

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  return res.json();
}

export function createGithubIssue(taskId: string): Promise<Task> {
  return fetch(`/tasks/${taskId}/github-issue`, { method: "POST" }).then((res) => parseResponse<Task>(res));
}

export function getGithubPrStatus(taskId: string): Promise<PullRequestStatus | null> {
  return fetch(`/tasks/${taskId}/github-pr`).then((res) => parseResponse<PullRequestStatus | null>(res));
}
