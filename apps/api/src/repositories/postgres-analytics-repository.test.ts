import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type pg from "pg";
import { createPool } from "../db/pool.js";
import { runMigrations } from "../db/schema.js";
import { PostgresAnalyticsRepository } from "./postgres-analytics-repository.js";
import { PostgresBoardRepository } from "./postgres-board-repository.js";
import { PostgresSprintRepository } from "./postgres-sprint-repository.js";
import { PostgresTaskRepository } from "./postgres-task-repository.js";

// Requires a reachable Postgres matching DATABASE_URL (defaults to the
// docker-compose `postgres` service) — run `docker compose up -d postgres`
// before `pnpm --filter @teampulse/api test`.
describe("PostgresAnalyticsRepository", () => {
  let pool: pg.Pool;
  let repo: PostgresAnalyticsRepository;
  let taskRepo: PostgresTaskRepository;
  let boardRepo: PostgresBoardRepository;
  let sprintRepo: PostgresSprintRepository;
  let workspaceId: string;
  let ticketNumber = 1;

  function nextKey(): string {
    return `PGA-${ticketNumber++}`;
  }

  beforeAll(async () => {
    pool = createPool();
    await runMigrations(pool);
    repo = new PostgresAnalyticsRepository(pool);
    taskRepo = new PostgresTaskRepository(pool);
    boardRepo = new PostgresBoardRepository(pool);
    sprintRepo = new PostgresSprintRepository(pool);
  });

  beforeEach(async () => {
    await pool.query(
      "TRUNCATE tasks, task_events, users, sprints, board_columns, boards, workspaces RESTART IDENTITY CASCADE",
    );
    workspaceId = crypto.randomUUID();
    await pool.query(
      "INSERT INTO workspaces (id, name, key, next_ticket_number) VALUES ($1, 'Test', 'PGA', 1)",
      [workspaceId],
    );
  });

  afterAll(async () => {
    await pool.end();
  });

  async function makeKanbanBoardWithFourColumns() {
    const board = await boardRepo.create(workspaceId, { name: "Main" });
    const labels = ["Todo", "In Progress", "Review", "Done"];
    const columnIds: string[] = [];
    for (const [index, label] of labels.entries()) {
      const id = crypto.randomUUID();
      await pool.query("INSERT INTO board_columns (id, board_id, label, position) VALUES ($1, $2, $3, $4)", [
        id,
        board.id,
        label,
        index,
      ]);
      columnIds.push(id);
    }
    return { board, columnIds };
  }

  it("counts tasks by status, zero-filling any status with no tasks, and excludes epics", async () => {
    const { columnIds } = await makeKanbanBoardWithFourColumns();
    await taskRepo.create({ title: "Todo task", columnId: columnIds[0], workspaceId, key: nextKey() });
    await taskRepo.create({ title: "Done task", columnId: columnIds[3], workspaceId, key: nextKey() });
    await taskRepo.create({ title: "An epic", workspaceId, key: nextKey(), isEpic: true });

    const data = await repo.get(workspaceId);

    expect(data.statusCounts).toEqual([
      { status: "todo", label: "To Do", taskCount: 1 },
      { status: "in_progress", label: "In Progress", taskCount: 0 },
      { status: "review", label: "Review", taskCount: 0 },
      { status: "done", label: "Done", taskCount: 1 },
    ]);
  });

  it("groups tasks by assignee, summing story points, with a null-assignee 'Unassigned' bucket", async () => {
    const { columnIds } = await makeKanbanBoardWithFourColumns();
    const aliceId = crypto.randomUUID();
    await pool.query("INSERT INTO users (id, name, email) VALUES ($1, 'Alice', 'alice@example.com')", [aliceId]);

    await taskRepo.create({
      title: "T1",
      columnId: columnIds[0],
      workspaceId,
      key: nextKey(),
      assigneeId: aliceId,
      storyPoints: 3,
    });
    await taskRepo.create({
      title: "T2",
      columnId: columnIds[3],
      workspaceId,
      key: nextKey(),
      assigneeId: aliceId,
      storyPoints: 8,
    });
    await taskRepo.create({ title: "T3", columnId: columnIds[1], workspaceId, key: nextKey(), storyPoints: 5 });

    const data = await repo.get(workspaceId);

    expect(data.byAssignee).toEqual(
      expect.arrayContaining([
        { assigneeId: aliceId, assigneeName: "Alice", taskCount: 2, storyPoints: 11 },
        { assigneeId: null, assigneeName: "Unassigned", taskCount: 1, storyPoints: 5 },
      ]),
    );
  });

  it("sums story points per sprint via the sprint's board columns, ordered by sprintIndex", async () => {
    const sprint2Board = await boardRepo.create(workspaceId, { name: "2026Q1S2", type: "sprint" });
    const sprint1Board = await boardRepo.create(workspaceId, { name: "2026Q1S1", type: "sprint" });
    const sprint2 = await sprintRepo.create({
      workspaceId,
      boardId: sprint2Board.id,
      sprintIndex: 1,
      quarterLabel: "2026Q1",
      sprintNumberInQuarter: 2,
      code: "2026Q1S2",
      startDate: "2026-01-19",
      endDate: "2026-02-01",
    });
    const sprint1 = await sprintRepo.create({
      workspaceId,
      boardId: sprint1Board.id,
      sprintIndex: 0,
      quarterLabel: "2026Q1",
      sprintNumberInQuarter: 1,
      code: "2026Q1S1",
      startDate: "2026-01-05",
      endDate: "2026-01-18",
    });
    const sprint1ColumnId = crypto.randomUUID();
    const sprint2ColumnId = crypto.randomUUID();
    await pool.query("INSERT INTO board_columns (id, board_id, label, position) VALUES ($1, $2, 'Todo', 0)", [
      sprint1ColumnId,
      sprint1Board.id,
    ]);
    await pool.query("INSERT INTO board_columns (id, board_id, label, position) VALUES ($1, $2, 'Todo', 0)", [
      sprint2ColumnId,
      sprint2Board.id,
    ]);
    await taskRepo.create({ title: "S1 task", columnId: sprint1ColumnId, workspaceId, key: nextKey(), storyPoints: 5 });
    await taskRepo.create({ title: "S2 task A", columnId: sprint2ColumnId, workspaceId, key: nextKey(), storyPoints: 3 });
    await taskRepo.create({ title: "S2 task B", columnId: sprint2ColumnId, workspaceId, key: nextKey(), storyPoints: 2 });

    const data = await repo.get(workspaceId);

    expect(data.sprintPoints).toEqual([
      { sprintId: sprint1.id, sprintCode: "2026Q1S1", sprintIndex: 0, totalStoryPoints: 5 },
      { sprintId: sprint2.id, sprintCode: "2026Q1S2", sprintIndex: 1, totalStoryPoints: 5 },
    ]);
  });

  it("computes average lead time from a task's first entry into Todo to its first entry into Done", async () => {
    const { columnIds } = await makeKanbanBoardWithFourColumns();

    const task = await taskRepo.create({ title: "Fast task", columnId: columnIds[0], workspaceId, key: nextKey() });
    await pool.query("UPDATE task_events SET created_at = now() - interval '10 hours' WHERE task_id = $1", [task.id]);
    await taskRepo.update(task.id, { columnId: columnIds[1] });
    await taskRepo.update(task.id, { columnId: columnIds[3] });

    const data = await repo.get(workspaceId);

    expect(data.leadTime.sampleSize).toBe(1);
    expect(data.leadTime.averageLeadTimeHours).not.toBeNull();
    expect(data.leadTime.averageLeadTimeHours as number).toBeGreaterThan(9.9);
    expect(data.leadTime.averageLeadTimeHours as number).toBeLessThan(10.1);
  });

  it("falls back to first/last column position when no column label matches 'to do'/'done'", async () => {
    const board = await boardRepo.create(workspaceId, { name: "Custom" });
    const startId = crypto.randomUUID();
    const middleId = crypto.randomUUID();
    const endId = crypto.randomUUID();
    await pool.query("INSERT INTO board_columns (id, board_id, label, position) VALUES ($1, $2, 'Backlog', 0)", [
      startId,
      board.id,
    ]);
    await pool.query("INSERT INTO board_columns (id, board_id, label, position) VALUES ($1, $2, 'Doing', 1)", [
      middleId,
      board.id,
    ]);
    await pool.query("INSERT INTO board_columns (id, board_id, label, position) VALUES ($1, $2, 'Shipped', 2)", [
      endId,
      board.id,
    ]);

    const task = await taskRepo.create({ title: "Custom flow task", columnId: startId, workspaceId, key: nextKey() });
    await taskRepo.update(task.id, { columnId: endId });

    const data = await repo.get(workspaceId);

    expect(data.leadTime.sampleSize).toBe(1);
    expect(data.leadTime.averageLeadTimeHours).not.toBeNull();
  });

  it("reports no sample when no task has completed a ToDo->Done transition", async () => {
    const { columnIds } = await makeKanbanBoardWithFourColumns();
    await taskRepo.create({ title: "Still in progress", columnId: columnIds[1], workspaceId, key: nextKey() });

    const data = await repo.get(workspaceId);

    expect(data.leadTime).toEqual({ averageLeadTimeHours: null, sampleSize: 0 });
  });
});
