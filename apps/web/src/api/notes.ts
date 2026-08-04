import type { CreateNoteInput, Note, UpdateNoteInput } from "@teampulse/shared";

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export function listNotes(taskId?: string): Promise<Note[]> {
  const query = taskId ? `?taskId=${taskId}` : "";
  return fetch(`/notes${query}`).then((res) => parseResponse<Note[]>(res));
}

export function createNote(input: CreateNoteInput): Promise<Note> {
  return fetch("/notes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }).then((res) => parseResponse<Note>(res));
}

export function updateNote(id: string, input: UpdateNoteInput): Promise<Note> {
  return fetch(`/notes/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }).then((res) => parseResponse<Note>(res));
}

export function deleteNote(id: string): Promise<void> {
  return fetch(`/notes/${id}`, { method: "DELETE" }).then((res) => parseResponse<void>(res));
}
