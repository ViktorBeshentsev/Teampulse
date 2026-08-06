import type { BoardColumn, CreateBoardColumnInput, UpdateBoardColumnInput } from "@teampulse/shared";

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export function listBoardColumns(boardId: string): Promise<BoardColumn[]> {
  return fetch(`/boards/${boardId}/columns`).then((res) => parseResponse<BoardColumn[]>(res));
}

export function createBoardColumn(boardId: string, input: CreateBoardColumnInput): Promise<BoardColumn> {
  return fetch(`/boards/${boardId}/columns`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }).then((res) => parseResponse<BoardColumn>(res));
}

export function updateBoardColumn(id: string, input: UpdateBoardColumnInput): Promise<BoardColumn> {
  return fetch(`/board-columns/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }).then((res) => parseResponse<BoardColumn>(res));
}

export function deleteBoardColumn(id: string): Promise<void> {
  return fetch(`/board-columns/${id}`, { method: "DELETE" }).then((res) => parseResponse<void>(res));
}
