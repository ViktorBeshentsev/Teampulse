import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type pg from "pg";
import { createPool } from "../db/pool.js";
import { runMigrations } from "../db/schema.js";
import { PostgresTaskRepository } from "./postgres-task-repository.js";

// Requires a reachable Postgres matching DATABASE_URL (defaults to the
// docker-compose `postgres` service) — run `docker compose up -d postgres`
// before `pnpm --filter @teampulse/api test`.
describe("PostgresTaskRepository", () => {
  let pool: pg.Pool;
  let repo: PostgresTaskRepository;
  let workspaceId: string;
  let columnId: string;
  let doneColumnId: string;
  let ticketNumber = 1;

  function nextKey(): string {
    return `PGT-${ticketNumber++}`;
  }

  beforeAll(async () => {
    pool = createPool();
    await runMigrations(pool);
    repo = new PostgresTaskRepository(pool);
  });

  let aliceId: string;

  beforeEach(async () => {
    // Also truncates workspaces/boards/board_columns (cascading) so each test
    // gets a fresh workspace fixture with no risk of a stale "PGT" key
    // colliding with a previous run's leftover row.
    await pool.query(
      "TRUNCATE tasks, task_events, users, board_columns, boards, workspaces RESTART IDENTITY CASCADE",
    );
    aliceId = crypto.randomUUID();
    await pool.query("INSERT INTO users (id, name, email) VALUES ($1, 'Alice', 'alice@example.com')", [
      aliceId,
    ]);

    // A dedicated workspace/board/columns, recreated fresh every test. "Todo"
    // sits at position 0 and "Done" at position 3 so the repository's
    // best-effort legacy-status derivation maps them the same way the old
    // fixed TASK_STATUSES enum did.
    workspaceId = crypto.randomUUID();
    const boardId = crypto.randomUUID();
    columnId = crypto.randomUUID();
    doneColumnId = crypto.randomUUID();
    await pool.query(
      "INSERT INTO workspaces (id, name, key, next_ticket_number) VALUES ($1, 'Test', 'PGT', 1)",
      [workspaceId],
    );
    await pool.query("INSERT INTO boards (id, workspace_id, name, position) VALUES ($1, $2, 'Main', 0)", [
      boardId,
      workspaceId,
    ]);
    await pool.query("INSERT INTO board_columns (id, board_id, label, position) VALUES ($1, $2, 'Todo', 0)", [
      columnId,
      boardId,
    ]);
    await pool.query("INSERT INTO board_columns (id, board_id, label, position) VALUES ($1, $2, 'Done', 3)", [
      doneColumnId,
      boardId,
    ]);
  });

  afterAll(async () => {
    await pool.end();
  });

  it("creates a task with defaults and an assignee, and records a created event", async () => {
    const task = await repo.create({
      title: "Write docs",
      columnId,
      workspaceId,
      key: nextKey(),
      assigneeId: aliceId,
    });

    expect(task.columnId).toBe(columnId);
    expect(task.workspaceId).toBe(workspaceId);
    expect(task.priority).toBe("medium");
    expect(task.assigneeId).toBe(aliceId);
    expect(await repo.list()).toEqual([task]);

    const { rows } = await pool.query("SELECT * FROM task_events WHERE task_id = $1", [task.id]);
    expect(rows).toHaveLength(1);
    expect(rows[0].event_type).toBe("created");
  });

  it("mirrors the column's position into the legacy status column", async () => {
    const task = await repo.create({ title: "Write docs", columnId, workspaceId, key: nextKey() });
    const doneTask = await repo.create({ title: "Ship it", columnId: doneColumnId, workspaceId, key: nextKey() });

    const { rows } = await pool.query<{ id: string; status: string }>(
      "SELECT id, status FROM tasks WHERE id = ANY($1)",
      [[task.id, doneTask.id]],
    );
    const statusById = Object.fromEntries(rows.map((r) => [r.id, r.status]));
    expect(statusById[task.id]).toBe("todo");
    expect(statusById[doneTask.id]).toBe("done");
  });

  it("links a github issue to a task and records a github_issue_created event", async () => {
    const task = await repo.create({ title: "Write docs", columnId, workspaceId, key: nextKey() });

    const linked = await repo.linkGithubIssue(task.id, {
      number: 42,
      url: "https://github.com/o/r/issues/42",
    });

    expect(linked?.githubIssueNumber).toBe(42);
    expect(linked?.githubIssueUrl).toBe("https://github.com/o/r/issues/42");

    const { rows } = await pool.query(
      "SELECT * FROM task_events WHERE task_id = $1 ORDER BY created_at",
      [task.id],
    );
    expect(rows.map((r) => r.event_type)).toEqual(["created", "github_issue_created"]);
  });

  it("returns undefined when linking a github issue to a missing task", async () => {
    const result = await repo.linkGithubIssue("00000000-0000-0000-0000-000000000000", {
      number: 1,
      url: "x",
    });
    expect(result).toBeUndefined();
  });

  it("creates a task with an explicit priority", async () => {
    const task = await repo.create({
      title: "Write docs",
      columnId,
      workspaceId,
      key: nextKey(),
      priority: "urgent",
    });

    expect(task.priority).toBe("urgent");
  });

  it("creates a task with story points", async () => {
    const task = await repo.create({
      title: "Write docs",
      columnId,
      workspaceId,
      key: nextKey(),
      storyPoints: 13,
    });

    expect(task.storyPoints).toBe(13);
  });

  it("clears story points via an explicit null patch", async () => {
    const task = await repo.create({ title: "Write docs", columnId, workspaceId, key: nextKey(), storyPoints: 5 });

    const updated = await repo.update(task.id, { storyPoints: null });

    expect(updated?.storyPoints).toBeUndefined();
  });

  it("leaves story points untouched when omitted from the patch", async () => {
    const task = await repo.create({ title: "Write docs", columnId, workspaceId, key: nextKey(), storyPoints: 5 });

    const updated = await repo.update(task.id, { title: "Renamed" });

    expect(updated?.storyPoints).toBe(5);
  });

  it("gets a task by id", async () => {
    const task = await repo.create({ title: "Write docs", columnId, workspaceId, key: nextKey() });

    expect(await repo.get(task.id)).toEqual(task);
    expect(await repo.get("00000000-0000-0000-0000-000000000000")).toBeUndefined();
  });

  it("gets a task by its key", async () => {
    const key = nextKey();
    const task = await repo.create({ title: "Write docs", columnId, workspaceId, key });

    expect(await repo.findByKey(key)).toEqual(task);
    expect(await repo.findByKey("NOPE-1")).toBeUndefined();
  });

  it("updates a task's columnId, bumps updatedAt, and records an updated event", async () => {
    const task = await repo.create({ title: "Write docs", columnId, workspaceId, key: nextKey() });

    const updated = await repo.update(task.id, { columnId: doneColumnId });

    expect(updated?.columnId).toBe(doneColumnId);
    expect(updated?.title).toBe("Write docs");

    const { rows } = await pool.query(
      "SELECT * FROM task_events WHERE task_id = $1 ORDER BY created_at",
      [task.id],
    );
    expect(rows.map((r) => r.event_type)).toEqual(["created", "updated"]);
  });

  it("returns undefined when updating a missing task", async () => {
    expect(
      await repo.update("00000000-0000-0000-0000-000000000000", { columnId: doneColumnId }),
    ).toBeUndefined();
  });

  it("updates a task's title, description, and assignee", async () => {
    const task = await repo.create({ title: "Write docs", columnId, workspaceId, key: nextKey() });

    const updated = await repo.update(task.id, {
      title: "Write better docs",
      description: "Add examples",
      assigneeId: aliceId,
    });

    expect(updated?.title).toBe("Write better docs");
    expect(updated?.description).toBe("Add examples");
    expect(updated?.assigneeId).toBe(aliceId);
  });

  it("clears the assignee via an explicit null patch", async () => {
    const task = await repo.create({ title: "Write docs", columnId, workspaceId, key: nextKey(), assigneeId: aliceId });

    const updated = await repo.update(task.id, { assigneeId: null });

    expect(updated?.assigneeId).toBeUndefined();
  });

  it("leaves the assignee untouched when omitted from the patch", async () => {
    const task = await repo.create({ title: "Write docs", columnId, workspaceId, key: nextKey(), assigneeId: aliceId });

    const updated = await repo.update(task.id, { title: "Renamed" });

    expect(updated?.assigneeId).toBe(aliceId);
  });

  it("updates a task's priority and records an updated event", async () => {
    const task = await repo.create({ title: "Write docs", columnId, workspaceId, key: nextKey() });

    const updated = await repo.update(task.id, { priority: "high" });

    expect(updated?.priority).toBe("high");

    const { rows } = await pool.query(
      "SELECT * FROM task_events WHERE task_id = $1 ORDER BY created_at",
      [task.id],
    );
    expect(rows.map((r) => r.event_type)).toEqual(["created", "updated"]);
  });

  it("filters by columnId", async () => {
    const todo = await repo.create({ title: "Todo task", columnId, workspaceId, key: nextKey() });
    const done = await repo.create({ title: "Done task", columnId: doneColumnId, workspaceId, key: nextKey() });

    expect(await repo.list({ columnId })).toEqual([todo]);
    expect(await repo.list({ columnId: doneColumnId })).toEqual([done]);
  });

  it("filters by priority, and by columnId and priority together", async () => {
    const low = await repo.create({ title: "Low task", columnId, workspaceId, key: nextKey(), priority: "low" });
    const highTodo = await repo.create({
      title: "High task",
      columnId,
      workspaceId,
      key: nextKey(),
      priority: "high",
    });
    await repo.create({
      title: "High done task",
      columnId: doneColumnId,
      workspaceId,
      key: nextKey(),
      priority: "high",
    });

    expect(await repo.list({ priority: "low" })).toEqual([low]);
    expect(await repo.list({ columnId, priority: "high" })).toEqual([highTodo]);
  });

  it("filters by assigneeId", async () => {
    const mine = await repo.create({ title: "Assigned to Alice", columnId, workspaceId, key: nextKey(), assigneeId: aliceId });
    await repo.create({ title: "Unassigned", columnId, workspaceId, key: nextKey() });

    expect(await repo.list({ assigneeId: aliceId })).toEqual([mine]);
  });

  it("removes a task, keeping its event trail with task_id set to null", async () => {
    const task = await repo.create({ title: "Write docs", columnId, workspaceId, key: nextKey() });

    expect(await repo.remove(task.id)).toBe(true);
    expect(await repo.remove(task.id)).toBe(false);
    expect(await repo.list()).toEqual([]);

    const { rows } = await pool.query(
      "SELECT * FROM task_events WHERE event_type = 'deleted' ORDER BY created_at",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].task_id).toBeNull();
  });
});
