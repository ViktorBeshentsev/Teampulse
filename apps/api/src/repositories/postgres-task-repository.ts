import type pg from "pg";
import { and, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { TASK_STATUSES } from "@teampulse/shared";
import type { StoryPoints, Task, TaskPriority, UpdateTaskInput } from "@teampulse/shared";
import { boardColumnsTable, taskEventsTable, tasksTable } from "../db/drizzle-schema.js";
import type { CreateTaskRepositoryInput, TaskListFilters, TaskRepository } from "./task-repository.js";

type TaskRow = typeof tasksTable.$inferSelect;

function mapRow(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? undefined,
    assigneeId: row.assigneeId ?? undefined,
    // Non-null: every row is either created through create() (which always
    // supplies it) or backfilled by the startup migration (see db/schema.ts).
    workspaceId: row.workspaceId as string,
    // Genuinely absent for epics — never set, never backfilled.
    columnId: row.columnId ?? undefined,
    key: row.key as string,
    priority: row.priority as TaskPriority,
    // Cast: the column only ever receives a value that already passed
    // storyPointsSchema at the Zod layer, so any stored value is one of the
    // Fibonacci literals.
    storyPoints: (row.storyPoints ?? undefined) as StoryPoints | undefined,
    githubIssueNumber: row.githubIssueNumber ?? undefined,
    githubIssueUrl: row.githubIssueUrl ?? undefined,
    isEpic: row.isEpic,
    parentTaskId: row.parentTaskId ?? undefined,
    epicId: row.epicId ?? undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// Best-effort mirror of a column's position into the legacy `status` enum,
// written only so tools/mcp-teampulse's workload/stale-task queries (which
// still group by tasks.status) keep returning meaningful data. Not exposed
// through the public Task type or this repository's own read paths.
function legacyStatusForPosition(position: number): (typeof TASK_STATUSES)[number] {
  const clamped = Math.min(Math.max(position, 0), TASK_STATUSES.length - 1);
  return TASK_STATUSES[clamped];
}

export class PostgresTaskRepository implements TaskRepository {
  private readonly db: ReturnType<typeof drizzle>;

  constructor(pool: pg.Pool) {
    this.db = drizzle(pool);
  }

  async list(filters: TaskListFilters = {}): Promise<Task[]> {
    const conditions = [];
    if (filters.workspaceId) conditions.push(eq(tasksTable.workspaceId, filters.workspaceId));
    if (filters.workspaceIds) conditions.push(inArray(tasksTable.workspaceId, filters.workspaceIds));
    if (filters.columnId) conditions.push(eq(tasksTable.columnId, filters.columnId));
    if (filters.columnIds) conditions.push(inArray(tasksTable.columnId, filters.columnIds));
    if (filters.priority) conditions.push(eq(tasksTable.priority, filters.priority));
    if (filters.isEpic !== undefined) conditions.push(eq(tasksTable.isEpic, filters.isEpic));
    if (filters.epicId) conditions.push(eq(tasksTable.epicId, filters.epicId));
    if (filters.parentTaskId) conditions.push(eq(tasksTable.parentTaskId, filters.parentTaskId));
    if (filters.assigneeId) conditions.push(eq(tasksTable.assigneeId, filters.assigneeId));

    const rows = await this.db
      .select()
      .from(tasksTable)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(tasksTable.createdAt);
    return rows.map(mapRow);
  }

  async get(id: string): Promise<Task | undefined> {
    const [row] = await this.db.select().from(tasksTable).where(eq(tasksTable.id, id));
    return row ? mapRow(row) : undefined;
  }

  async findByKey(key: string): Promise<Task | undefined> {
    const [row] = await this.db.select().from(tasksTable).where(eq(tasksTable.key, key));
    return row ? mapRow(row) : undefined;
  }

  async create(input: CreateTaskRepositoryInput): Promise<Task> {
    return this.db.transaction(async (tx) => {
      // Epics never have a columnId — the legacy status mirror is unused for
      // them (nothing reads it), so it's left at its default.
      let status: (typeof TASK_STATUSES)[number] = TASK_STATUSES[0];
      if (input.columnId) {
        const [column] = await tx
          .select({ position: boardColumnsTable.position })
          .from(boardColumnsTable)
          .where(eq(boardColumnsTable.id, input.columnId));
        status = legacyStatusForPosition(column?.position ?? 0);
      }

      const now = new Date();
      const [row] = await tx
        .insert(tasksTable)
        .values({
          id: crypto.randomUUID(),
          title: input.title,
          description: input.description ?? null,
          assigneeId: input.assigneeId ?? null,
          workspaceId: input.workspaceId,
          columnId: input.columnId ?? null,
          key: input.key,
          priority: input.priority ?? "medium",
          storyPoints: input.storyPoints ?? null,
          isEpic: input.isEpic ?? false,
          parentTaskId: input.parentTaskId ?? null,
          status,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      const task = mapRow(row);
      await tx.insert(taskEventsTable).values({
        taskId: task.id,
        eventType: "created",
        payload: task,
        createdAt: new Date(),
      });
      return task;
    });
  }

  async update(id: string, input: UpdateTaskInput): Promise<Task | undefined> {
    return this.db.transaction(async (tx) => {
      let status: (typeof TASK_STATUSES)[number] | undefined;
      if (input.columnId !== undefined) {
        const [column] = await tx
          .select({ position: boardColumnsTable.position })
          .from(boardColumnsTable)
          .where(eq(boardColumnsTable.id, input.columnId));
        status = legacyStatusForPosition(column?.position ?? 0);
      }

      const [row] = await tx
        .update(tasksTable)
        .set({
          ...(input.title !== undefined && { title: input.title }),
          ...(input.description !== undefined && { description: input.description }),
          ...(input.assigneeId !== undefined && { assigneeId: input.assigneeId }),
          ...(input.columnId !== undefined && { columnId: input.columnId }),
          ...(input.priority !== undefined && { priority: input.priority }),
          ...(input.storyPoints !== undefined && { storyPoints: input.storyPoints }),
          ...(input.epicId !== undefined && { epicId: input.epicId }),
          ...(status !== undefined && { status }),
          updatedAt: new Date(),
        })
        .where(eq(tasksTable.id, id))
        .returning();
      if (!row) {
        return undefined;
      }
      const task = mapRow(row);
      await tx.insert(taskEventsTable).values({
        taskId: task.id,
        eventType: "updated",
        payload: task,
        createdAt: new Date(),
      });
      return task;
    });
  }

  async remove(id: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.select().from(tasksTable).where(eq(tasksTable.id, id));
      if (!row) {
        return false;
      }
      // The event must be inserted before the DELETE — the FK requires the
      // parent row to still exist at insert time. ON DELETE SET NULL then
      // detaches it from the row being removed within this same transaction.
      await tx.insert(taskEventsTable).values({
        taskId: row.id,
        eventType: "deleted",
        payload: mapRow(row),
        createdAt: new Date(),
      });
      await tx.delete(tasksTable).where(eq(tasksTable.id, id));
      return true;
    });
  }

  async linkGithubIssue(id: string, issue: { number: number; url: string }): Promise<Task | undefined> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(tasksTable)
        .set({
          githubIssueNumber: issue.number,
          githubIssueUrl: issue.url,
          updatedAt: new Date(),
        })
        .where(eq(tasksTable.id, id))
        .returning();
      if (!row) {
        return undefined;
      }
      const task = mapRow(row);
      await tx.insert(taskEventsTable).values({
        taskId: task.id,
        eventType: "github_issue_created",
        payload: task,
        createdAt: new Date(),
      });
      return task;
    });
  }
}
