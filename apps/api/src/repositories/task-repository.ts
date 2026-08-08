import type { CreateTaskInput, Task, TaskPriority, UpdateTaskInput } from "@teampulse/shared";

// Repository-level input, distinct from the wire-level CreateTaskInput:
// workspaceId and key are always server-derived (from the column's board and
// the workspace's atomic ticket counter — see routes/tasks.ts), never
// client-supplied. Same split as CreateNoteRepositoryInput/CreateNoteInput.
export interface CreateTaskRepositoryInput extends Omit<CreateTaskInput, "columnId"> {
  workspaceId: string;
  key: string;
  // Optional here (unlike the wire-level CreateTaskInput, where it's
  // required) — an epic never has one.
  columnId?: string;
  // Route-derived, never client-supplied at the wire level — set by
  // routes/epics.ts (isEpic: true, no columnId) and routes/subtasks.ts
  // (parentTaskId), respectively. Defaults to isEpic: false otherwise.
  isEpic?: boolean;
  parentTaskId?: string;
}

export interface TaskListFilters {
  workspaceId?: string;
  // A regular user's accessible-workspace scoping filter (see
  // canAccessWorkspace/routes/tasks.ts) — undefined means "no restriction"
  // (admin/moderator), same optionality convention as columnIds below.
  workspaceIds?: string[];
  columnId?: string;
  columnIds?: string[];
  priority?: TaskPriority;
  isEpic?: boolean;
  epicId?: string;
  parentTaskId?: string;
  assigneeId?: string;
}

export interface TaskRepository {
  list(filters?: TaskListFilters): Promise<Task[]>;
  get(id: string): Promise<Task | undefined>;
  findByKey(key: string): Promise<Task | undefined>;
  create(input: CreateTaskRepositoryInput): Promise<Task>;
  update(id: string, input: UpdateTaskInput): Promise<Task | undefined>;
  remove(id: string): Promise<boolean>;
  linkGithubIssue(id: string, issue: { number: number; url: string }): Promise<Task | undefined>;
}

export class InMemoryTaskRepository implements TaskRepository {
  private readonly tasks = new Map<string, Task>();

  async list(filters: TaskListFilters = {}): Promise<Task[]> {
    const all = [...this.tasks.values()];
    return all.filter(
      (task) =>
        (!filters.workspaceId || task.workspaceId === filters.workspaceId) &&
        (!filters.workspaceIds || filters.workspaceIds.includes(task.workspaceId)) &&
        (!filters.columnId || task.columnId === filters.columnId) &&
        (!filters.columnIds || (task.columnId && filters.columnIds.includes(task.columnId))) &&
        (!filters.priority || task.priority === filters.priority) &&
        (filters.isEpic === undefined || task.isEpic === filters.isEpic) &&
        (!filters.epicId || task.epicId === filters.epicId) &&
        (!filters.parentTaskId || task.parentTaskId === filters.parentTaskId) &&
        (!filters.assigneeId || task.assigneeId === filters.assigneeId),
    );
  }

  async get(id: string): Promise<Task | undefined> {
    return this.tasks.get(id);
  }

  async findByKey(key: string): Promise<Task | undefined> {
    return [...this.tasks.values()].find((task) => task.key === key);
  }

  async create(input: CreateTaskRepositoryInput): Promise<Task> {
    const now = new Date().toISOString();
    const task: Task = {
      id: crypto.randomUUID(),
      title: input.title,
      description: input.description,
      assigneeId: input.assigneeId,
      workspaceId: input.workspaceId,
      columnId: input.columnId,
      key: input.key,
      priority: input.priority ?? "medium",
      storyPoints: input.storyPoints,
      isEpic: input.isEpic ?? false,
      parentTaskId: input.parentTaskId,
      createdAt: now,
      updatedAt: now,
    };
    this.tasks.set(task.id, task);
    return task;
  }

  async update(id: string, input: UpdateTaskInput): Promise<Task | undefined> {
    const existing = this.tasks.get(id);
    if (!existing) {
      return undefined;
    }
    const updated: Task = {
      ...existing,
      ...input,
      // Explicit `null` clears story points/assignee/epic; an absent key
      // (undefined) means "don't touch it" and keeps the existing value.
      storyPoints:
        input.storyPoints === null
          ? undefined
          : (input.storyPoints ?? existing.storyPoints),
      assigneeId:
        input.assigneeId === null ? undefined : (input.assigneeId ?? existing.assigneeId),
      epicId: input.epicId === null ? undefined : (input.epicId ?? existing.epicId),
      updatedAt: new Date().toISOString(),
    };
    this.tasks.set(id, updated);
    return updated;
  }

  async remove(id: string): Promise<boolean> {
    return this.tasks.delete(id);
  }

  async linkGithubIssue(id: string, issue: { number: number; url: string }): Promise<Task | undefined> {
    const existing = this.tasks.get(id);
    if (!existing) {
      return undefined;
    }
    const updated: Task = {
      ...existing,
      githubIssueNumber: issue.number,
      githubIssueUrl: issue.url,
      updatedAt: new Date().toISOString(),
    };
    this.tasks.set(id, updated);
    return updated;
  }
}
