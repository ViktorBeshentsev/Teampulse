// Legacy fixed-status enum. No longer part of the public `Task` shape (see
// below) — statuses are now dynamic, board-scoped `BoardColumn` rows. Kept
// exported because `tools/mcp-teampulse`'s workload/stale-task queries still
// group by the `tasks.status` DB column, which the API keeps populated as a
// best-effort mirror of each task's column position for that tool's benefit.
export const TASK_STATUSES = ["todo", "in_progress", "review", "done"] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ["low", "medium", "high", "urgent"] as const;

export type TaskPriority = (typeof TASK_PRIORITIES)[number];

// Jira-standard modified Fibonacci sequence: includes 0 ("no effort") and
// skips the mathematical sequence's duplicate leading 1.
export const STORY_POINT_VALUES = [0, 1, 2, 3, 5, 8, 13, 21] as const;

export type StoryPoints = (typeof STORY_POINT_VALUES)[number];

export interface Workspace {
  id: string;
  name: string;
  key: string;
  createdAt: string;
  updatedAt: string;
}

// "kanban" boards group tasks into user-configurable columns; "backlog"
// boards show a flat, priority-sorted issue list instead (no columns visible
// in the UI, though a single implicit column still backs task.columnId).
// Immutable after creation.
export const BOARD_TYPES = ["kanban", "backlog"] as const;

export type BoardType = (typeof BOARD_TYPES)[number];

export interface Board {
  id: string;
  workspaceId: string;
  name: string;
  type: BoardType;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export interface BoardColumn {
  id: string;
  boardId: string;
  label: string;
  position: number;
  createdAt: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  assigneeId?: string;
  workspaceId: string;
  columnId: string;
  key: string;
  priority: TaskPriority;
  storyPoints?: StoryPoints;
  githubIssueNumber?: number;
  githubIssueUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
}

export interface Note {
  id: string;
  taskId?: string;
  authorId: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}
