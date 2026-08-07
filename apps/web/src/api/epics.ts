import type { CreateEpicInput, Task } from "@teampulse/shared";

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export function listEpics(workspaceId: string): Promise<Task[]> {
  return fetch(`/workspaces/${workspaceId}/epics`).then((res) => parseResponse<Task[]>(res));
}

export function createEpic(workspaceId: string, input: CreateEpicInput): Promise<Task> {
  return fetch(`/workspaces/${workspaceId}/epics`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }).then((res) => parseResponse<Task>(res));
}
