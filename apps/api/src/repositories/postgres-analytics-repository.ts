import type pg from "pg";
import { and, desc, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { AnalyticsData, AnalyticsLeadTime, TaskStatus } from "@teampulse/shared";
import { TASK_STATUSES } from "@teampulse/shared";
import { boardColumnsTable, boardsTable, sprintsTable, taskEventsTable, tasksTable, usersTable } from "../db/drizzle-schema.js";
import { ANALYTICS_STATUS_LABELS } from "./analytics-repository.js";
import type { AnalyticsRepository } from "./analytics-repository.js";

const TODO_LABEL_PATTERN = /^to[\s-]?do$/i;
const DONE_LABEL_PATTERN = /^done$/i;

interface BoardColumnRow {
  id: string;
  boardId: string;
  label: string;
  position: number;
}

interface BoardTransitionColumns {
  todoColumnId: string;
  doneColumnId: string;
}

// Picks the "ToDo"-equivalent and "Done"-equivalent column for a board: a
// label match wins, otherwise the first/last column by position. Boards with
// only one column (or none) contribute no transition — a task there can never
// register a ToDo->Done lead time.
function pickTransitionColumns(columns: BoardColumnRow[]): BoardTransitionColumns | undefined {
  if (columns.length < 2) {
    return undefined;
  }
  const sorted = [...columns].sort((a, b) => a.position - b.position);
  const todo = sorted.find((column) => TODO_LABEL_PATTERN.test(column.label.trim())) ?? sorted[0];
  const done = sorted.find((column) => DONE_LABEL_PATTERN.test(column.label.trim())) ?? sorted[sorted.length - 1];
  if (todo.id === done.id) {
    return undefined;
  }
  return { todoColumnId: todo.id, doneColumnId: done.id };
}

export class PostgresAnalyticsRepository implements AnalyticsRepository {
  private readonly db: ReturnType<typeof drizzle>;

  constructor(pool: pg.Pool) {
    this.db = drizzle(pool);
  }

  async get(workspaceId: string): Promise<AnalyticsData> {
    const [statusCounts, byAssignee, sprintPoints, leadTime] = await Promise.all([
      this.getStatusCounts(workspaceId),
      this.getByAssignee(workspaceId),
      this.getSprintPoints(workspaceId),
      this.getLeadTime(workspaceId),
    ]);
    return { workspaceId, generatedAt: new Date().toISOString(), statusCounts, byAssignee, sprintPoints, leadTime };
  }

  private async getStatusCounts(workspaceId: string) {
    const rows = await this.db
      .select({ status: tasksTable.status, taskCount: sql<number>`count(*)::int` })
      .from(tasksTable)
      .where(and(eq(tasksTable.workspaceId, workspaceId), eq(tasksTable.isEpic, false)))
      .groupBy(tasksTable.status);
    const byStatus = new Map(rows.map((row) => [row.status as TaskStatus, row.taskCount]));
    return TASK_STATUSES.map((status) => ({
      status,
      label: ANALYTICS_STATUS_LABELS[status],
      taskCount: byStatus.get(status) ?? 0,
    }));
  }

  private async getByAssignee(workspaceId: string) {
    const rows = await this.db
      .select({
        assigneeId: tasksTable.assigneeId,
        name: usersTable.name,
        taskCount: sql<number>`count(*)::int`,
        storyPoints: sql<number>`coalesce(sum(${tasksTable.storyPoints}), 0)::int`,
      })
      .from(tasksTable)
      .leftJoin(usersTable, eq(usersTable.id, tasksTable.assigneeId))
      .where(and(eq(tasksTable.workspaceId, workspaceId), eq(tasksTable.isEpic, false)))
      .groupBy(tasksTable.assigneeId, usersTable.name)
      .orderBy(desc(sql`count(*)`));
    return rows.map((row) => ({
      assigneeId: row.assigneeId,
      assigneeName: row.assigneeId ? (row.name ?? "Unknown user") : "Unassigned",
      taskCount: row.taskCount,
      storyPoints: row.storyPoints,
    }));
  }

  private async getSprintPoints(workspaceId: string) {
    const rows = await this.db
      .select({
        sprintId: sprintsTable.id,
        code: sprintsTable.code,
        sprintIndex: sprintsTable.sprintIndex,
        totalStoryPoints: sql<number>`coalesce(sum(${tasksTable.storyPoints}), 0)::int`,
      })
      .from(sprintsTable)
      .leftJoin(boardColumnsTable, eq(boardColumnsTable.boardId, sprintsTable.boardId))
      .leftJoin(tasksTable, and(eq(tasksTable.columnId, boardColumnsTable.id), eq(tasksTable.isEpic, false)))
      .where(eq(sprintsTable.workspaceId, workspaceId))
      .groupBy(sprintsTable.id, sprintsTable.code, sprintsTable.sprintIndex)
      .orderBy(sprintsTable.sprintIndex);
    return rows.map((row) => ({
      sprintId: row.sprintId,
      sprintCode: row.code,
      sprintIndex: row.sprintIndex,
      totalStoryPoints: row.totalStoryPoints,
    }));
  }

  private async getLeadTime(workspaceId: string): Promise<AnalyticsLeadTime> {
    const columnRows = await this.db
      .select({
        id: boardColumnsTable.id,
        boardId: boardColumnsTable.boardId,
        label: boardColumnsTable.label,
        position: boardColumnsTable.position,
      })
      .from(boardColumnsTable)
      .innerJoin(boardsTable, eq(boardsTable.id, boardColumnsTable.boardId))
      .where(eq(boardsTable.workspaceId, workspaceId));

    const columnsByBoard = new Map<string, BoardColumnRow[]>();
    const boardIdByColumnId = new Map<string, string>();
    for (const row of columnRows) {
      const list = columnsByBoard.get(row.boardId) ?? [];
      list.push(row);
      columnsByBoard.set(row.boardId, list);
      boardIdByColumnId.set(row.id, row.boardId);
    }

    const transitionByBoard = new Map<string, BoardTransitionColumns>();
    for (const [boardId, columns] of columnsByBoard) {
      const transition = pickTransitionColumns(columns);
      if (transition) {
        transitionByBoard.set(boardId, transition);
      }
    }

    const eventRows = await this.db
      .select({
        taskId: taskEventsTable.taskId,
        createdAt: taskEventsTable.createdAt,
        columnId: sql<string | null>`${taskEventsTable.payload}->>'columnId'`,
      })
      .from(taskEventsTable)
      .innerJoin(tasksTable, eq(tasksTable.id, taskEventsTable.taskId))
      .where(and(eq(tasksTable.workspaceId, workspaceId), eq(tasksTable.isEpic, false)))
      .orderBy(taskEventsTable.taskId, taskEventsTable.createdAt);

    const leadTimesMs: number[] = [];
    let currentTaskId: string | null = null;
    let enteredTodoAt: Date | null = null;
    let taskDone = false;

    for (const row of eventRows) {
      if (row.taskId !== currentTaskId) {
        currentTaskId = row.taskId;
        enteredTodoAt = null;
        taskDone = false;
      }
      if (taskDone || !row.columnId) {
        continue;
      }
      const boardId = boardIdByColumnId.get(row.columnId);
      const transition = boardId ? transitionByBoard.get(boardId) : undefined;
      if (!transition) {
        continue;
      }
      if (!enteredTodoAt && row.columnId === transition.todoColumnId) {
        enteredTodoAt = row.createdAt;
      } else if (enteredTodoAt && row.columnId === transition.doneColumnId) {
        leadTimesMs.push(row.createdAt.getTime() - enteredTodoAt.getTime());
        taskDone = true;
      }
    }

    if (leadTimesMs.length === 0) {
      return { averageLeadTimeHours: null, sampleSize: 0 };
    }
    const averageMs = leadTimesMs.reduce((sum, ms) => sum + ms, 0) / leadTimesMs.length;
    return { averageLeadTimeHours: averageMs / 3_600_000, sampleSize: leadTimesMs.length };
  }
}
