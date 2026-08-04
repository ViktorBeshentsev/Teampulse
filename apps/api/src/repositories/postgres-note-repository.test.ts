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
    await pool.query("TRUNCATE notes, note_events, tasks, task_events, users RESTART IDENTITY CASCADE");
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

  it("creates a note and records a created event", async () => {
    const note = await repo.create({ authorId, body: "hello" });

    const { rows } = await pool.query("SELECT * FROM note_events WHERE note_id = $1", [note.id]);
    expect(rows).toHaveLength(1);
    expect(rows[0].event_type).toBe("created");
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

    const { rows } = await pool.query(
      "SELECT * FROM note_events WHERE note_id = $1 ORDER BY created_at",
      [note.id],
    );
    expect(rows.map((r) => r.event_type)).toEqual(["created", "updated"]);
  });

  it("returns undefined when updating a missing note, and writes no event", async () => {
    expect(
      await repo.update("00000000-0000-0000-0000-000000000000", { body: "updated" }),
    ).toBeUndefined();

    const { rows } = await pool.query("SELECT * FROM note_events");
    expect(rows).toHaveLength(0);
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

  it("removes a note, writing a deleted event whose note_id is null", async () => {
    const note = await repo.create({ authorId, body: "hello" });

    expect(await repo.remove(note.id)).toBe(true);

    const { rows } = await pool.query(
      "SELECT * FROM note_events WHERE event_type = 'deleted' ORDER BY created_at",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].note_id).toBeNull();
  });

  it("does not write a deleted event when a note is removed via a cascading task delete", async () => {
    const { rows: taskRows } = await pool.query(
      "INSERT INTO tasks (id, title, status, priority) VALUES ($1, 'Write docs', 'todo', 'medium') RETURNING id",
      [crypto.randomUUID()],
    );
    const taskId = taskRows[0].id;
    const note = await repo.create({ taskId, authorId, body: "attached" });

    await pool.query("DELETE FROM tasks WHERE id = $1", [taskId]);

    expect(await repo.get(note.id)).toBeUndefined();

    // The cascade deletes the note directly in the database, bypassing
    // PostgresNoteRepository.remove() — so no "deleted" event is ever
    // written for this note. Its pre-existing "created" event row
    // survives (it's not deleted), but note_events' own
    // ON DELETE SET NULL foreign key detaches its note_id to NULL once
    // the parent note row is gone.
    const { rows } = await pool.query("SELECT * FROM note_events ORDER BY created_at");
    expect(rows.map((r) => r.event_type)).toEqual(["created"]);
    expect(rows[0].note_id).toBeNull();
  });
});
