import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type pg from "pg";
import { createPool } from "../db/pool.js";
import { runMigrations } from "../db/schema.js";
import { PostgresBoardColumnRepository } from "./postgres-board-column-repository.js";

// Requires a reachable Postgres matching DATABASE_URL (defaults to the
// docker-compose `postgres` service) — run `docker compose up -d postgres`
// before `pnpm --filter @teampulse/api test`.
describe("PostgresBoardColumnRepository", () => {
  let pool: pg.Pool;
  let repo: PostgresBoardColumnRepository;
  let boardId: string;

  beforeAll(async () => {
    pool = createPool();
    await runMigrations(pool);
    repo = new PostgresBoardColumnRepository(pool);
  });

  beforeEach(async () => {
    await pool.query("TRUNCATE tasks, board_columns, boards, workspaces RESTART IDENTITY CASCADE");
    const workspaceId = crypto.randomUUID();
    boardId = crypto.randomUUID();
    await pool.query(
      "INSERT INTO workspaces (id, name, key, next_ticket_number) VALUES ($1, 'Test', 'PGC', 1)",
      [workspaceId],
    );
    await pool.query("INSERT INTO boards (id, workspace_id, name, position) VALUES ($1, $2, 'Main', 0)", [
      boardId,
      workspaceId,
    ]);
  });

  afterAll(async () => {
    await pool.end();
  });

  it("creates a column at position 0 and lists it", async () => {
    const column = await repo.create(boardId, { label: "Todo" });

    expect(column.boardId).toBe(boardId);
    expect(column.position).toBe(0);
    expect(await repo.listByBoard(boardId)).toEqual([column]);
  });

  it("appends subsequent columns at the end of the board's list", async () => {
    const todo = await repo.create(boardId, { label: "Todo" });
    const done = await repo.create(boardId, { label: "Done" });

    expect(todo.position).toBe(0);
    expect(done.position).toBe(1);
    expect(await repo.listByBoard(boardId)).toEqual([todo, done]);
  });

  it("gets a column by id", async () => {
    const column = await repo.create(boardId, { label: "Todo" });

    expect(await repo.get(column.id)).toEqual(column);
    expect(await repo.get("00000000-0000-0000-0000-000000000000")).toBeUndefined();
  });

  it("updates a column's label and position", async () => {
    const column = await repo.create(boardId, { label: "Todo" });

    const updated = await repo.update(column.id, { label: "Renamed", position: 2 });

    expect(updated?.label).toBe("Renamed");
    expect(updated?.position).toBe(2);
  });

  it("returns undefined when updating a missing column", async () => {
    expect(
      await repo.update("00000000-0000-0000-0000-000000000000", { label: "Renamed" }),
    ).toBeUndefined();
  });

  it("removes a column", async () => {
    const column = await repo.create(boardId, { label: "Todo" });

    expect(await repo.remove(column.id)).toBe(true);
    expect(await repo.remove(column.id)).toBe(false);
    expect(await repo.listByBoard(boardId)).toEqual([]);
  });
});
