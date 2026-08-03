export const TASK_STATUSES = ["todo", "in_progress", "review", "done"] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];

export interface Task {
  id: string;
  title: string;
  description?: string;
  assignee?: string;
  status: TaskStatus;
  createdAt: string;
  updatedAt: string;
}
