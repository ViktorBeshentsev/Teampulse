import type pg from "pg";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type {
  CreateTaskInput,
  Task,
  TaskPriority,
  TaskStatus,
  UpdateTaskInput,
} from "@teampulse/shared";
import { taskEventsTable, tasksTable } from "../db/drizzle-schema.js";
import type { TaskRepository } from "./task-repository.js";

type TaskRow = typeof tasksTable.$inferSelect;

function mapRow(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? undefined,
    assigneeId: row.assigneeId ?? undefined,
    status: row.status as TaskStatus,
    priority: row.priority as TaskPriority,
    githubIssueNumber: row.githubIssueNumber ?? undefined,
    githubIssueUrl: row.githubIssueUrl ?? undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class PostgresTaskRepository implements TaskRepository {
  private readonly db: ReturnType<typeof drizzle>;

  constructor(pool: pg.Pool) {
    this.db = drizzle(pool);
  }

  async list(status?: TaskStatus, priority?: TaskPriority): Promise<Task[]> {
    const conditions = [];
    if (status) conditions.push(eq(tasksTable.status, status));
    if (priority) conditions.push(eq(tasksTable.priority, priority));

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

  async create(input: CreateTaskInput): Promise<Task> {
    return this.db.transaction(async (tx) => {
      const now = new Date();
      const [row] = await tx
        .insert(tasksTable)
        .values({
          id: crypto.randomUUID(),
          title: input.title,
          description: input.description ?? null,
          assigneeId: input.assigneeId ?? null,
          status: input.status ?? "todo",
          priority: input.priority ?? "medium",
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
      const [row] = await tx
        .update(tasksTable)
        .set({
          ...(input.title !== undefined && { title: input.title }),
          ...(input.description !== undefined && { description: input.description }),
          ...(input.assigneeId !== undefined && { assigneeId: input.assigneeId }),
          ...(input.status !== undefined && { status: input.status }),
          ...(input.priority !== undefined && { priority: input.priority }),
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
