import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type pg from "pg";
import { createPool } from "../db/pool.js";
import { runMigrations } from "../db/schema.js";
import { PostgresBoardRepository } from "./postgres-board-repository.js";

// Requires a reachable Postgres matching DATABASE_URL (defaults to the
// docker-compose `postgres` service) — run `docker compose up -d postgres`
// before `pnpm --filter @teampulse/api test`.
describe("PostgresBoardRepository", () => {
  let pool: pg.Pool;
  let repo: PostgresBoardRepository;
  let workspaceId: string;

  beforeAll(async () => {
    pool = createPool();
    await runMigrations(pool);
    repo = new PostgresBoardRepository(pool);
  });

  beforeEach(async () => {
    await pool.query("TRUNCATE tasks, board_columns, boards, workspaces RESTART IDENTITY CASCADE");
    workspaceId = crypto.randomUUID();
    await pool.query(
      "INSERT INTO workspaces (id, name, key, next_ticket_number) VALUES ($1, 'Test', 'PGB', 1)",
      [workspaceId],
    );
  });

  afterAll(async () => {
    await pool.end();
  });

  it("creates a board at position 0 and lists it", async () => {
    const board = await repo.create(workspaceId, { name: "Main" });

    expect(board.workspaceId).toBe(workspaceId);
    expect(board.position).toBe(0);
    expect(await repo.listByWorkspace(workspaceId)).toEqual([board]);
  });

  it("defaults type to kanban when omitted, and persists an explicit backlog type", async () => {
    const kanban = await repo.create(workspaceId, { name: "Main" });
    const backlog = await repo.create(workspaceId, { name: "Backlog", type: "backlog" });

    expect(kanban.type).toBe("kanban");
    expect(backlog.type).toBe("backlog");
    expect(await repo.get(backlog.id)).toEqual(backlog);
  });

  it("appends subsequent boards at the end of the workspace's list", async () => {
    const main = await repo.create(workspaceId, { name: "Main" });
    const backlog = await repo.create(workspaceId, { name: "Backlog" });

    expect(main.position).toBe(0);
    expect(backlog.position).toBe(1);
    expect(await repo.listByWorkspace(workspaceId)).toEqual([main, backlog]);
  });

  it("gets a board by id", async () => {
    const board = await repo.create(workspaceId, { name: "Main" });

    expect(await repo.get(board.id)).toEqual(board);
    expect(await repo.get("00000000-0000-0000-0000-000000000000")).toBeUndefined();
  });

  it("updates a board's name and position", async () => {
    const board = await repo.create(workspaceId, { name: "Main" });

    const updated = await repo.update(board.id, { name: "Renamed", position: 3 });

    expect(updated?.name).toBe("Renamed");
    expect(updated?.position).toBe(3);
  });

  it("returns undefined when updating a missing board", async () => {
    expect(
      await repo.update("00000000-0000-0000-0000-000000000000", { name: "Renamed" }),
    ).toBeUndefined();
  });

  it("removes a board, cascading to its columns", async () => {
    const board = await repo.create(workspaceId, { name: "Main" });
    await pool.query("INSERT INTO board_columns (id, board_id, label, position) VALUES ($1, $2, 'Todo', 0)", [
      crypto.randomUUID(),
      board.id,
    ]);

    expect(await repo.remove(board.id)).toBe(true);
    const { rows } = await pool.query("SELECT * FROM board_columns WHERE board_id = $1", [board.id]);
    expect(rows).toHaveLength(0);
  });
});
