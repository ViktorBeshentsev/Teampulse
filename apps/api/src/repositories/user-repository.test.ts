import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type pg from "pg";
import { createPool } from "../db/pool.js";
import { runMigrations } from "../db/schema.js";
import { PostgresUserRepository } from "./user-repository.js";

// Requires a reachable Postgres matching DATABASE_URL (defaults to the
// docker-compose `postgres` service) — run `docker compose up -d postgres`
// before `pnpm --filter @teampulse/api test`.
describe("PostgresUserRepository", () => {
  let pool: pg.Pool;
  let repo: PostgresUserRepository;

  beforeAll(async () => {
    pool = createPool();
    await runMigrations(pool);
    repo = new PostgresUserRepository(pool);
  });

  beforeEach(async () => {
    await pool.query("TRUNCATE tasks, task_events, users RESTART IDENTITY CASCADE");
  });

  afterAll(async () => {
    await pool.end();
  });

  it("lists users ordered by name", async () => {
    await pool.query("INSERT INTO users (id, name, email) VALUES ($1, 'Bob', 'bob@example.com')", [
      crypto.randomUUID(),
    ]);
    await pool.query("INSERT INTO users (id, name, email) VALUES ($1, 'Alice', 'alice@example.com')", [
      crypto.randomUUID(),
    ]);

    const users = await repo.list();

    expect(users.map((u) => u.name)).toEqual(["Alice", "Bob"]);
  });

  it("returns an empty list when there are no users", async () => {
    expect(await repo.list()).toEqual([]);
  });
});
