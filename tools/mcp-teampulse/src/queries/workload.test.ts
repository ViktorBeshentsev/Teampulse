import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type pg from "pg";
import { createPool } from "../db/pool.js";
import { runMigrations } from "../db/schema.js";
import { getTeamWorkload } from "./workload.js";

// Requires a reachable Postgres matching DATABASE_URL (defaults to the
// docker-compose `postgres` service) — run `docker compose up -d postgres`
// before `pnpm --filter @teampulse/mcp-teampulse test`.
describe("getTeamWorkload", () => {
  let pool: pg.Pool;
  let aliceId: string;

  beforeAll(async () => {
    pool = createPool();
    await runMigrations(pool);
  });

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

  async function insertTask(id: string, assigneeId: string | null, status: string) {
    await pool.query(
      `INSERT INTO tasks (id, title, assignee_id, status) VALUES ($1, 'Task', $2, $3)`,
      [id, assigneeId, status],
    );
  }

  it("groups counts by assignee and status, zero-filling missing statuses", async () => {
    await insertTask("11111111-1111-1111-1111-111111111111", aliceId, "todo");
    await insertTask("22222222-2222-2222-2222-222222222222", aliceId, "done");
    await insertTask("33333333-3333-3333-3333-333333333333", null, "todo");

    const workload = await getTeamWorkload(pool);

    const alice = workload.find((w) => w.assigneeId === aliceId);
    expect(alice?.assigneeName).toBe("Alice");
    expect(alice?.counts).toEqual({ todo: 1, in_progress: 0, review: 0, done: 1 });

    const unassigned = workload.find((w) => w.assigneeId === null);
    expect(unassigned?.assigneeName).toBeNull();
    expect(unassigned?.counts).toEqual({ todo: 1, in_progress: 0, review: 0, done: 0 });
  });

  it("returns an empty array when there are no tasks", async () => {
    expect(await getTeamWorkload(pool)).toEqual([]);
  });
});
