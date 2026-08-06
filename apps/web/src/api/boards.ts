import type { Board, CreateBoardInput, UpdateBoardInput } from "@teampulse/shared";

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export function listBoards(workspaceId: string): Promise<Board[]> {
  return fetch(`/workspaces/${workspaceId}/boards`).then((res) => parseResponse<Board[]>(res));
}

export function createBoard(workspaceId: string, input: CreateBoardInput): Promise<Board> {
  return fetch(`/workspaces/${workspaceId}/boards`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }).then((res) => parseResponse<Board>(res));
}

export function updateBoard(id: string, input: UpdateBoardInput): Promise<Board> {
  return fetch(`/boards/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }).then((res) => parseResponse<Board>(res));
}

export function deleteBoard(id: string): Promise<void> {
  return fetch(`/boards/${id}`, { method: "DELETE" }).then((res) => parseResponse<void>(res));
}
