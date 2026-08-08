import type {
  Board,
  CreateSubtaskInput,
  CreateTaskInput,
  MyTicket,
  Task,
  TaskPriority,
  UpdateTaskInput,
} from "@teampulse/shared";

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export function listTasks(
  boardId?: string,
  priority?: TaskPriority,
  epicId?: string,
  parentTaskId?: string,
): Promise<Task[]> {
  const params = new URLSearchParams();
  if (boardId) {
    params.set("boardId", boardId);
  }
  if (priority) {
    params.set("priority", priority);
  }
  if (epicId) {
    params.set("epicId", epicId);
  }
  if (parentTaskId) {
    params.set("parentTaskId", parentTaskId);
  }
  const query = params.toString() ? `?${params.toString()}` : "";
  return fetch(`/tasks${query}`).then((res) => parseResponse<Task[]>(res));
}

export function getTask(id: string): Promise<Task> {
  return fetch(`/tasks/${id}`).then((res) => parseResponse<Task>(res));
}

export function getTaskByKey(key: string): Promise<Task> {
  return fetch(`/tasks/key/${encodeURIComponent(key)}`).then((res) => parseResponse<Task>(res));
}

export function getTaskBoard(id: string): Promise<Board> {
  return fetch(`/tasks/${id}/board`).then((res) => parseResponse<Board>(res));
}

export function getMyTickets(): Promise<MyTicket[]> {
  return fetch("/tasks/mine").then((res) => parseResponse<MyTicket[]>(res));
}

export function createSubtask(parentTaskId: string, input: CreateSubtaskInput): Promise<Task> {
  return fetch(`/tasks/${parentTaskId}/subtasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }).then((res) => parseResponse<Task>(res));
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
