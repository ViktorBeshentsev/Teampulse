import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type pg from "pg";
import { createPool } from "../db/pool.js";
import { runMigrations } from "../db/schema.js";
import { findStaleTasks } from "./stale-tasks.js";

// Requires a reachable Postgres matching DATABASE_URL (defaults to the
// docker-compose `postgres` service) — run `docker compose up -d postgres`
// before `pnpm --filter @teampulse/mcp-teampulse test`.
describe("findStaleTasks", () => {
  let pool: pg.Pool;

  beforeAll(async () => {
    pool = createPool();
    await runMigrations(pool);
  });

  beforeEach(async () => {
    await pool.query("TRUNCATE tasks, task_events, users RESTART IDENTITY CASCADE");
  });

  afterAll(async () => {
    await pool.end();
  });

  it("includes a task whose only event is older than N days", async () => {
    await pool.query(
      `INSERT INTO tasks (id, title, status) VALUES ('11111111-1111-1111-1111-111111111111', 'Old task', 'todo')`,
    );
    await pool.query(
      `INSERT INTO task_events (task_id, event_type, payload, created_at)
       VALUES ('11111111-1111-1111-1111-111111111111', 'created', '{}', now() - interval '10 days')`,
    );

    const stale = await findStaleTasks(pool, 5);

    expect(stale).toHaveLength(1);
    expect(stale[0].id).toBe("11111111-1111-1111-1111-111111111111");
    expect(stale[0].lastEventAt).not.toBeNull();
  });

  it("excludes a task with a recent event", async () => {
    await pool.query(
      `INSERT INTO tasks (id, title, status) VALUES ('22222222-2222-2222-2222-222222222222', 'Fresh task', 'todo')`,
    );
    await pool.query(
      `INSERT INTO task_events (task_id, event_type, payload) VALUES ('22222222-2222-2222-2222-222222222222', 'created', '{}')`,
    );

    expect(await findStaleTasks(pool, 5)).toEqual([]);
  });

  it("includes a task with zero events, with lastEventAt null", async () => {
    await pool.query(
      `INSERT INTO tasks (id, title, status) VALUES ('33333333-3333-3333-3333-333333333333', 'Never touched', 'todo')`,
    );

    const stale = await findStaleTasks(pool, 5);

    expect(stale).toHaveLength(1);
    expect(stale[0].lastEventAt).toBeNull();
  });
});
