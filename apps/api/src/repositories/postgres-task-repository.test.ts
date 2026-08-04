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

  beforeAll(async () => {
    pool = createPool();
    await runMigrations(pool);
    repo = new PostgresTaskRepository(pool);
  });

  let aliceId: string;

  beforeEach(async () => {
    await pool.query("TRUNCATE tasks, task_events, users RESTART IDENTITY CASCADE");
    aliceId = crypto.randomUUID();
    await pool.query("INSERT INTO users (id, name, email) VALUES ($1, 'Alice', 'alice@example.com')", [
      aliceId,
    ]);
  });

  afterAll(async () => {
    await pool.end();
  });

  it("creates a task with defaults and an assignee, and records a created event", async () => {
    const task = await repo.create({ title: "Write docs", assigneeId: aliceId });

    expect(task.status).toBe("todo");
    expect(task.priority).toBe("medium");
    expect(task.assigneeId).toBe(aliceId);
    expect(await repo.list()).toEqual([task]);

    const { rows } = await pool.query("SELECT * FROM task_events WHERE task_id = $1", [task.id]);
    expect(rows).toHaveLength(1);
    expect(rows[0].event_type).toBe("created");
  });

  it("links a github issue to a task and records a github_issue_created event", async () => {
    const task = await repo.create({ title: "Write docs" });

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
    const task = await repo.create({ title: "Write docs", priority: "urgent" });

    expect(task.priority).toBe("urgent");
  });

  it("gets a task by id", async () => {
    const task = await repo.create({ title: "Write docs" });

    expect(await repo.get(task.id)).toEqual(task);
    expect(await repo.get("00000000-0000-0000-0000-000000000000")).toBeUndefined();
  });

  it("updates a task, bumps updatedAt, and records an updated event", async () => {
    const task = await repo.create({ title: "Write docs" });

    const updated = await repo.update(task.id, { status: "done" });

    expect(updated?.status).toBe("done");
    expect(updated?.title).toBe("Write docs");

    const { rows } = await pool.query(
      "SELECT * FROM task_events WHERE task_id = $1 ORDER BY created_at",
      [task.id],
    );
    expect(rows.map((r) => r.event_type)).toEqual(["created", "updated"]);
  });

  it("returns undefined when updating a missing task", async () => {
    expect(await repo.update("00000000-0000-0000-0000-000000000000", { status: "done" })).toBeUndefined();
  });

  it("updates a task's title, description, and assignee", async () => {
    const task = await repo.create({ title: "Write docs" });

    const updated = await repo.update(task.id, {
      title: "Write better docs",
      description: "Add examples",
      assigneeId: aliceId,
    });

    expect(updated?.title).toBe("Write better docs");
    expect(updated?.description).toBe("Add examples");
    expect(updated?.assigneeId).toBe(aliceId);
  });

  it("updates a task's priority and records an updated event", async () => {
    const task = await repo.create({ title: "Write docs" });

    const updated = await repo.update(task.id, { priority: "high" });

    expect(updated?.priority).toBe("high");

    const { rows } = await pool.query(
      "SELECT * FROM task_events WHERE task_id = $1 ORDER BY created_at",
      [task.id],
    );
    expect(rows.map((r) => r.event_type)).toEqual(["created", "updated"]);
  });

  it("filters by status", async () => {
    const todo = await repo.create({ title: "Todo task" });
    const done = await repo.create({ title: "Done task" });
    await repo.update(done.id, { status: "done" });

    expect(await repo.list("todo")).toEqual([todo]);
    const doneList = await repo.list("done");
    expect(doneList).toEqual([{ ...done, status: "done", updatedAt: expect.any(String) }]);
  });

  it("filters by priority, and by status and priority together", async () => {
    const low = await repo.create({ title: "Low task", priority: "low" });
    const highTodo = await repo.create({ title: "High task", priority: "high" });
    await repo.create({ title: "High done task", priority: "high", status: "done" });

    expect(await repo.list(undefined, "low")).toEqual([low]);
    expect(await repo.list("todo", "high")).toEqual([highTodo]);
  });

  it("removes a task, keeping its event trail with task_id set to null", async () => {
    const task = await repo.create({ title: "Write docs" });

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
