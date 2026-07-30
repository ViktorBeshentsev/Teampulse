import type { CreateTaskInput, Task, TaskStatus, UpdateTaskInput } from "@teampulse/shared";

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export function listTasks(status?: TaskStatus): Promise<Task[]> {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  return fetch(`/tasks${query}`).then((res) => parseResponse<Task[]>(res));
}

export function createTask(input: CreateTaskInput): Promise<Task> {
  return fetch("/tasks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }).then((res) => parseResponse<Task>(res));
}

export function updateTask(id: string, input: UpdateTaskInput): Promise<Task> {
  return fetch(`/tasks/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }).then((res) => parseResponse<Task>(res));
}

export function deleteTask(id: string): Promise<void> {
  return fetch(`/tasks/${id}`, { method: "DELETE" }).then((res) => parseResponse<void>(res));
}
