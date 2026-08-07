import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type pg from "pg";
import { createPool } from "../db/pool.js";
import { runMigrations } from "../db/schema.js";
import { PostgresBoardColumnRepository } from "../repositories/postgres-board-column-repository.js";
import { PostgresBoardRepository } from "../repositories/postgres-board-repository.js";
import { PostgresSprintRepository } from "../repositories/postgres-sprint-repository.js";
import { ensureSprintsUpToDate } from "./sprint-service.js";

// Requires a reachable Postgres matching DATABASE_URL (defaults to the
// docker-compose `postgres` service) — run `docker compose up -d postgres`
// before `pnpm --filter @teampulse/api test`. This specifically exercises
// the real (workspace_id, sprint_index) unique-constraint race — the
// in-memory double (sprint-service.test.ts) can't reproduce true concurrent
// interleaving.
describe("ensureSprintsUpToDate against real Postgres", () => {
  let pool: pg.Pool;
  let deps: {
    boardRepository: PostgresBoardRepository;
    boardColumnRepository: PostgresBoardColumnRepository;
    sprintRepository: PostgresSprintRepository;
  };
  let workspaceId: string;
  const referenceDate = new Date(Date.UTC(2026, 7, 7));

  beforeAll(async () => {
    pool = createPool();
    await runMigrations(pool);
    deps = {
      boardRepository: new PostgresBoardRepository(pool),
      boardColumnRepository: new PostgresBoardColumnRepository(pool),
      sprintRepository: new PostgresSprintRepository(pool),
    };
  });

  beforeEach(async () => {
    await pool.query("TRUNCATE tasks, board_columns, boards, workspaces RESTART IDENTITY CASCADE");
    workspaceId = crypto.randomUUID();
    await pool.query(
      "INSERT INTO workspaces (id, name, key, next_ticket_number) VALUES ($1, 'Test', 'PGE', 1)",
      [workspaceId],
    );
  });

  afterAll(async () => {
    await pool.end();
  });

  it("never duplicates a sprintIndex and never leaves an orphan board when two ensure calls race", async () => {
    await Promise.all([
      ensureSprintsUpToDate(deps, workspaceId, referenceDate),
      ensureSprintsUpToDate(deps, workspaceId, referenceDate),
    ]);

    const sprints = await deps.sprintRepository.listByWorkspace(workspaceId);
    const indices = sprints.map((s) => s.sprintIndex);
    expect(new Set(indices).size).toBe(indices.length);
    expect(indices).toEqual([...indices].sort((a, b) => a - b));

    const boards = await deps.boardRepository.listByWorkspace(workspaceId);
    const sprintBoards = boards.filter((b) => b.type === "sprint");
    const boardIdsWithSprint = new Set(sprints.map((s) => s.boardId));
    for (const board of sprintBoards) {
      expect(boardIdsWithSprint.has(board.id)).toBe(true);
    }
  });

  it("is idempotent across repeated sequential calls", async () => {
    await ensureSprintsUpToDate(deps, workspaceId, referenceDate);
    const first = await deps.sprintRepository.listByWorkspace(workspaceId);

    await ensureSprintsUpToDate(deps, workspaceId, referenceDate);
    const second = await deps.sprintRepository.listByWorkspace(workspaceId);

    expect(second.map((s) => s.id)).toEqual(first.map((s) => s.id));
  });
});
