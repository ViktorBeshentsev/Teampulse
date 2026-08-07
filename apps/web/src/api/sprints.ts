import type { GenerateSprintPeriodInput, Sprint, UpdateSprintStatusInput } from "@teampulse/shared";

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export function listSprints(workspaceId: string): Promise<Sprint[]> {
  return fetch(`/workspaces/${workspaceId}/sprints`).then((res) => parseResponse<Sprint[]>(res));
}

export function getSprintByBoard(boardId: string): Promise<Sprint> {
  return fetch(`/boards/${boardId}/sprint`).then((res) => parseResponse<Sprint>(res));
}

export function updateSprintStatus(id: string, input: UpdateSprintStatusInput): Promise<Sprint> {
  return fetch(`/sprints/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }).then((res) => parseResponse<Sprint>(res));
}

export function generateNextSprintPeriod(
  workspaceId: string,
  input: GenerateSprintPeriodInput,
): Promise<Sprint[]> {
  return fetch(`/workspaces/${workspaceId}/sprints/quarters`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }).then((res) => parseResponse<Sprint[]>(res));
}
