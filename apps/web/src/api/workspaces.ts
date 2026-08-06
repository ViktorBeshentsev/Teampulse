import type { CreateWorkspaceInput, UpdateWorkspaceInput, Workspace } from "@teampulse/shared";

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export function listWorkspaces(): Promise<Workspace[]> {
  return fetch("/workspaces").then((res) => parseResponse<Workspace[]>(res));
}

export function createWorkspace(input: CreateWorkspaceInput): Promise<Workspace> {
  return fetch("/workspaces", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }).then((res) => parseResponse<Workspace>(res));
}

export function updateWorkspace(id: string, input: UpdateWorkspaceInput): Promise<Workspace> {
  return fetch(`/workspaces/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }).then((res) => parseResponse<Workspace>(res));
}

export function deleteWorkspace(id: string): Promise<void> {
  return fetch(`/workspaces/${id}`, { method: "DELETE" }).then((res) => parseResponse<void>(res));
}
