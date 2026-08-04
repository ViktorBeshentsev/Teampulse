import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type pg from "pg";
import { createPool } from "../db/pool.js";
import { runMigrations } from "../db/schema.js";
import { PostgresNoteRepository } from "./postgres-note-repository.js";

// Requires a reachable Postgres matching DATABASE_URL (defaults to the
// docker-compose `postgres` service) — run `docker compose up -d postgres`
// before `pnpm --filter @teampulse/api test`.
describe("PostgresNoteRepository", () => {
  let pool: pg.Pool;
  let repo: PostgresNoteRepository;
  let authorId: string;

  beforeAll(async () => {
    pool = createPool();
    await runMigrations(pool);
    repo = new PostgresNoteRepository(pool);
  });

  beforeEach(async () => {
    await pool.query("TRUNCATE notes, tasks, task_events, users RESTART IDENTITY CASCADE");
    authorId = crypto.randomUUID();
    await pool.query("INSERT INTO users (id, name, email) VALUES ($1, 'Alice', 'alice@example.com')", [
      authorId,
    ]);
  });

  afterAll(async () => {
    await pool.end();
  });

  it("creates a standalone note and lists it", async () => {
    const note = await repo.create({ authorId, body: "hello" });

    expect(note.taskId).toBeUndefined();
    expect(await repo.list()).toEqual([note]);
  });

  it("creates a note attached to a task", async () => {
    const { rows } = await pool.query(
      "INSERT INTO tasks (id, title, status, priority) VALUES ($1, 'Write docs', 'todo', 'medium') RETURNING id",
      [crypto.randomUUID()],
    );
    const taskId = rows[0].id;

    const note = await repo.create({ taskId, authorId, body: "attached" });

    expect(note.taskId).toBe(taskId);
  });

  it("gets a note by id", async () => {
    const note = await repo.create({ authorId, body: "hello" });

    expect(await repo.get(note.id)).toEqual(note);
    expect(await repo.get("00000000-0000-0000-0000-000000000000")).toBeUndefined();
  });

  it("filters by taskId", async () => {
    const { rows } = await pool.query(
      "INSERT INTO tasks (id, title, status, priority) VALUES ($1, 'Write docs', 'todo', 'medium') RETURNING id",
      [crypto.randomUUID()],
    );
    const taskId = rows[0].id;
    const attached = await repo.create({ taskId, authorId, body: "attached" });
    await repo.create({ authorId, body: "standalone" });

    expect(await repo.list(taskId)).toEqual([attached]);
  });

  it("updates a note's body and bumps updatedAt", async () => {
    const note = await repo.create({ authorId, body: "hello" });

    const updated = await repo.update(note.id, { body: "updated" });

    expect(updated?.body).toBe("updated");
    expect(updated?.updatedAt).not.toBe(note.updatedAt);
  });

  it("returns undefined when updating a missing note", async () => {
    expect(
      await repo.update("00000000-0000-0000-0000-000000000000", { body: "updated" }),
    ).toBeUndefined();
  });

  it("removes a note, and deletes it when its task is deleted", async () => {
    const { rows } = await pool.query(
      "INSERT INTO tasks (id, title, status, priority) VALUES ($1, 'Write docs', 'todo', 'medium') RETURNING id",
      [crypto.randomUUID()],
    );
    const taskId = rows[0].id;
    const note = await repo.create({ taskId, authorId, body: "attached" });

    expect(await repo.remove(note.id)).toBe(true);
    expect(await repo.remove(note.id)).toBe(false);

    const other = await repo.create({ taskId, authorId, body: "cascaded" });
    await pool.query("DELETE FROM tasks WHERE id = $1", [taskId]);

    expect(await repo.get(other.id)).toBeUndefined();
  });
});
