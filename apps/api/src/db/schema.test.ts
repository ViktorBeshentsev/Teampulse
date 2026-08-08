import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type pg from "pg";
import { createPool } from "./pool.js";
import { runMigrations } from "./schema.js";
import { PostgresBoardColumnRepository } from "../repositories/postgres-board-column-repository.js";
import { PostgresBoardRepository } from "../repositories/postgres-board-repository.js";
import { PostgresTaskRepository } from "../repositories/postgres-task-repository.js";

// Requires a reachable Postgres matching DATABASE_URL (defaults to the
// docker-compose `postgres` service) — run `docker compose up -d postgres`
// before `pnpm --filter @teampulse/api test`.
describe("removeEmptyKanbanBoards (exercised via a second runMigrations call)", () => {
  let pool: pg.Pool;
  let boardRepository: PostgresBoardRepository;
  let boardColumnRepository: PostgresBoardColumnRepository;
  let taskRepository: PostgresTaskRepository;
  let workspaceId: string;

  beforeAll(async () => {
    pool = createPool();
    await runMigrations(pool);
    boardRepository = new PostgresBoardRepository(pool);
    boardColumnRepository = new PostgresBoardColumnRepository(pool);
    taskRepository = new PostgresTaskRepository(pool);
  });

  beforeEach(async () => {
    await pool.query("TRUNCATE tasks, board_columns, boards, workspaces RESTART IDENTITY CASCADE");
    workspaceId = crypto.randomUUID();
    await pool.query(
      "INSERT INTO workspaces (id, name, key, next_ticket_number) VALUES ($1, 'Test', 'SCH', 1)",
      [workspaceId],
    );
  });

  afterAll(async () => {
    await pool.end();
  });

  it("removes a kanban board with no tasks", async () => {
    const board = await boardRepository.create(workspaceId, { name: "Main", type: "kanban" });

    await runMigrations(pool);

    expect(await boardRepository.get(board.id)).toBeUndefined();
  });

  it("keeps a kanban board that has at least one task", async () => {
    const board = await boardRepository.create(workspaceId, { name: "Main", type: "kanban" });
    const column = await boardColumnRepository.create(board.id, { label: "Todo" });
    await taskRepository.create({ title: "Keep me", workspaceId, columnId: column.id, key: "SCH-1" });

    await runMigrations(pool);

    expect(await boardRepository.get(board.id)).toBeDefined();
  });

  it("leaves empty non-kanban boards untouched", async () => {
    const backlog = await boardRepository.create(workspaceId, { name: "Backlog", type: "backlog" });
    const sprint = await boardRepository.create(workspaceId, { name: "2026Q1S1", type: "sprint" });

    await runMigrations(pool);

    expect(await boardRepository.get(backlog.id)).toBeDefined();
    expect(await boardRepository.get(sprint.id)).toBeDefined();
  });
});
