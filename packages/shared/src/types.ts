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
  description?: string;
  createdAt: string;
  updatedAt: string;
}

// "kanban" boards group tasks into user-configurable columns; "backlog"
// boards show a flat, priority-sorted issue list instead (no columns visible
// in the UI, though a single implicit column still backs task.columnId);
// "sprint" boards are a real, dated iteration (see Sprint below) and are
// otherwise a full Kanban board under the hood. Immutable after creation.
export const BOARD_TYPES = ["kanban", "backlog", "sprint"] as const;

export type BoardType = (typeof BOARD_TYPES)[number];

// "sprint" boards are only ever created by the internal sprint-provisioning
// service (apps/api/src/services/sprint-service.ts), and a general-purpose
// "kanban" board is never user-creatable either — the only board a user can
// bring into existence themselves is the workspace's single on-demand
// Backlog board.
export const USER_CREATABLE_BOARD_TYPES = ["backlog"] as const;

export type UserCreatableBoardType = (typeof USER_CREATABLE_BOARD_TYPES)[number];

export const SPRINT_STATUSES = ["planned", "active", "completed"] as const;

export type SprintStatus = (typeof SPRINT_STATUSES)[number];

// A 2-week iteration, 1:1 with a Board (type "sprint") via boardId. code/
// quarterLabel are denormalized display values computed once at creation
// from sprintIndex — see apps/api/src/services/sprint-dates.ts.
export interface Sprint {
  id: string;
  workspaceId: string;
  boardId: string;
  sprintIndex: number;
  quarterLabel: string;
  sprintNumberInQuarter: number;
  code: string;
  startDate: string;
  endDate: string;
  status: SprintStatus;
  createdAt: string;
  updatedAt: string;
}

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
  // Optional — an epic (isEpic: true) never has a column; it isn't tracked
  // through any board's workflow.
  columnId?: string;
  key: string;
  priority: TaskPriority;
  storyPoints?: StoryPoints;
  githubIssueNumber?: number;
  githubIssueUrl?: string;
  // A "big container" task with no columnId/storyPoints, created via
  // POST /workspaces/:id/epics — its key is formatted "WORKSPACEKEY-E{n}" to
  // stay visually distinct from a regular task's "WORKSPACEKEY-{n}". Optional
  // (absent === false) purely so existing Task fixtures/literals across the
  // codebase don't all need updating for a field that's false for almost
  // every task — the API always sends it, but nothing should ever need to
  // construct a Task literal that omits it AND relies on it being `true`.
  isEpic?: boolean;
  // Set for a subtask — a full Task row created via POST /tasks/:id/subtasks,
  // linked to its parent. Absent for epics and top-level tasks.
  parentTaskId?: string;
  // The Epic (a Task with isEpic: true) this task belongs to, if any.
  // Never set on an epic or a subtask (UI-level restriction, not enforced
  // at the schema/DB level).
  epicId?: string;
  createdAt: string;
  updatedAt: string;
}

// "admin" has full rights plus the exclusive ability to grant roles to other
// users. "moderator" has full rights except creating/deleting workspaces and
// granting roles. "regular" (the default for every registration after the
// first) may only create tasks/subtasks, comment, and move a task between
// columns/backlog — see requireRole (apps/api/src/auth/require-role.ts) and
// the regular-user field restriction in PATCH /tasks/:id.
export const USER_ROLES = ["admin", "moderator", "regular"] as const;

export type UserRole = (typeof USER_ROLES)[number];

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  avatarUrl?: string;
  role: UserRole;
}

// A composite, read-only view — never sent as input, only returned by
// GET /tasks/mine — pairing a task assigned to the current user with the
// board/workspace/sprint context needed to group it (by workspace, then by
// Sprint or Backlog) without an N+1 lookup per task. `sprint` is only set
// when `board.type === "sprint"`.
export interface MyTicket {
  task: Task;
  board: Board;
  workspace: Workspace;
  sprint: Sprint | null;
}

export interface Note {
  id: string;
  taskId?: string;
  authorId: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

// A user's unread notifications — returned only by GET /notifications, never
// sent as input. Discriminated on `type` rather than one flat
// optional-everything shape, so each variant's display data is always
// present together (never partially). `promptedAt` (invitation only) is
// `null` until the first-visit "you were invited" modal has been shown for
// it once — see apps/web's InvitationPromptGate and
// .claude/docs/api.md's Authorization section for the full accept/defer/
// dismiss state machine.
export interface WorkspaceInvitationNotification {
  id: string;
  type: "workspace_invitation";
  createdAt: string;
  readAt?: string;
  invitationId: string;
  workspaceId: string;
  workspaceName: string;
  invitedByName?: string;
  promptedAt: string | null;
}

export interface TaskAssignedNotification {
  id: string;
  type: "task_assigned";
  createdAt: string;
  readAt?: string;
  taskId: string;
  taskKey: string;
  taskTitle: string;
}

export type Notification = WorkspaceInvitationNotification | TaskAssignedNotification;

// Analytics — a read-only, derived aggregate never sent as input, returned
// only by GET /workspaces/:workspaceId/analytics. Epics are excluded from
// every field below: they have no story points and no real column, so they'd
// distort every metric.
export interface AnalyticsStatusCount {
  status: TaskStatus;
  label: string;
  taskCount: number;
}

export interface AnalyticsAssigneeBreakdown {
  // null = the "Unassigned" bucket.
  assigneeId: string | null;
  assigneeName: string;
  taskCount: number;
  storyPoints: number;
}

export interface AnalyticsSprintPoints {
  sprintId: string;
  sprintCode: string;
  // For chronological ordering on the trend chart.
  sprintIndex: number;
  totalStoryPoints: number;
}

export interface AnalyticsLeadTime {
  // Average hours from a task first entering a "ToDo"-equivalent column to
  // first entering a "Done"-equivalent column afterward. null when
  // sampleSize is 0 (no task has completed that transition yet).
  averageLeadTimeHours: number | null;
  sampleSize: number;
}

export interface AnalyticsData {
  workspaceId: string;
  generatedAt: string;
  // Always all of TASK_STATUSES, zero-filled.
  statusCounts: AnalyticsStatusCount[];
  byAssignee: AnalyticsAssigneeBreakdown[];
  // Ordered by sprintIndex.
  sprintPoints: AnalyticsSprintPoints[];
  leadTime: AnalyticsLeadTime;
}
