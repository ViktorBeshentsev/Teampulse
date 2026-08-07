import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type pg from "pg";
import { createPool } from "../db/pool.js";
import { runMigrations } from "../db/schema.js";
import { PostgresBoardRepository } from "./postgres-board-repository.js";
import { PostgresSprintRepository } from "./postgres-sprint-repository.js";
import { DuplicateActiveSprintError } from "./sprint-repository.js";

// Requires a reachable Postgres matching DATABASE_URL (defaults to the
// docker-compose `postgres` service) — run `docker compose up -d postgres`
// before `pnpm --filter @teampulse/api test`.
describe("PostgresSprintRepository", () => {
  let pool: pg.Pool;
  let repo: PostgresSprintRepository;
  let boardRepo: PostgresBoardRepository;
  let workspaceId: string;

  beforeAll(async () => {
    pool = createPool();
    await runMigrations(pool);
    repo = new PostgresSprintRepository(pool);
    boardRepo = new PostgresBoardRepository(pool);
  });

  beforeEach(async () => {
    await pool.query("TRUNCATE tasks, board_columns, boards, workspaces RESTART IDENTITY CASCADE");
    workspaceId = crypto.randomUUID();
    await pool.query(
      "INSERT INTO workspaces (id, name, key, next_ticket_number) VALUES ($1, 'Test', 'PGS', 1)",
      [workspaceId],
    );
  });

  afterAll(async () => {
    await pool.end();
  });

  async function makeSprintBoard(name: string) {
    return boardRepo.create(workspaceId, { name, type: "sprint" });
  }

  it("creates a sprint defaulting to planned status, and gets it by id and by boardId", async () => {
    const board = await makeSprintBoard("2026Q1S1");

    const sprint = await repo.create({
      workspaceId,
      boardId: board.id,
      sprintIndex: 0,
      quarterLabel: "2026Q1",
      sprintNumberInQuarter: 1,
      code: "2026Q1S1",
      startDate: "2026-01-05",
      endDate: "2026-01-18",
    });

    expect(sprint.status).toBe("planned");
    expect(await repo.get(sprint.id)).toEqual(sprint);
    expect(await repo.getByBoardId(board.id)).toEqual(sprint);
  });

  it("lists a workspace's sprints ordered by sprintIndex", async () => {
    const boardA = await makeSprintBoard("2026Q1S2");
    const boardB = await makeSprintBoard("2026Q1S1");
    await repo.create({
      workspaceId,
      boardId: boardA.id,
      sprintIndex: 1,
      quarterLabel: "2026Q1",
      sprintNumberInQuarter: 2,
      code: "2026Q1S2",
      startDate: "2026-01-19",
      endDate: "2026-02-01",
    });
    await repo.create({
      workspaceId,
      boardId: boardB.id,
      sprintIndex: 0,
      quarterLabel: "2026Q1",
      sprintNumberInQuarter: 1,
      code: "2026Q1S1",
      startDate: "2026-01-05",
      endDate: "2026-01-18",
    });

    const sprints = await repo.listByWorkspace(workspaceId);
    expect(sprints.map((s) => s.sprintIndex)).toEqual([0, 1]);
  });

  it("returns the highest sprintIndex as the latest, or undefined for a workspace with none", async () => {
    expect(await repo.getLatest(workspaceId)).toBeUndefined();

    const board = await makeSprintBoard("2026Q1S1");
    const sprint = await repo.create({
      workspaceId,
      boardId: board.id,
      sprintIndex: 0,
      quarterLabel: "2026Q1",
      sprintNumberInQuarter: 1,
      code: "2026Q1S1",
      startDate: "2026-01-05",
      endDate: "2026-01-18",
    });

    expect(await repo.getLatest(workspaceId)).toEqual(sprint);
  });

  it("updates a sprint's status", async () => {
    const board = await makeSprintBoard("2026Q1S1");
    const sprint = await repo.create({
      workspaceId,
      boardId: board.id,
      sprintIndex: 0,
      quarterLabel: "2026Q1",
      sprintNumberInQuarter: 1,
      code: "2026Q1S1",
      startDate: "2026-01-05",
      endDate: "2026-01-18",
    });

    const updated = await repo.updateStatus(sprint.id, "active");
    expect(updated?.status).toBe("active");
  });

  it("returns undefined when updating the status of a missing sprint", async () => {
    expect(await repo.updateStatus("00000000-0000-0000-0000-000000000000", "active")).toBeUndefined();
  });

  it("rejects a second sprint at the same (workspace, sprintIndex)", async () => {
    const boardA = await makeSprintBoard("2026Q1S1");
    const boardB = await makeSprintBoard("2026Q1S1-again");
    await repo.create({
      workspaceId,
      boardId: boardA.id,
      sprintIndex: 0,
      quarterLabel: "2026Q1",
      sprintNumberInQuarter: 1,
      code: "2026Q1S1",
      startDate: "2026-01-05",
      endDate: "2026-01-18",
    });

    await expect(
      repo.create({
        workspaceId,
        boardId: boardB.id,
        sprintIndex: 0,
        quarterLabel: "2026Q1",
        sprintNumberInQuarter: 1,
        code: "2026Q1S1-dup",
        startDate: "2026-01-05",
        endDate: "2026-01-18",
      }),
    ).rejects.toThrow();
  });

  it("rejects starting a second sprint while another is already active in the same workspace", async () => {
    const boardA = await makeSprintBoard("2026Q1S1");
    const boardB = await makeSprintBoard("2026Q1S2");
    const first = await repo.create({
      workspaceId,
      boardId: boardA.id,
      sprintIndex: 0,
      quarterLabel: "2026Q1",
      sprintNumberInQuarter: 1,
      code: "2026Q1S1",
      startDate: "2026-01-05",
      endDate: "2026-01-18",
    });
    const second = await repo.create({
      workspaceId,
      boardId: boardB.id,
      sprintIndex: 1,
      quarterLabel: "2026Q1",
      sprintNumberInQuarter: 2,
      code: "2026Q1S2",
      startDate: "2026-01-19",
      endDate: "2026-02-01",
    });
    await repo.updateStatus(first.id, "active");

    await expect(repo.updateStatus(second.id, "active")).rejects.toThrow(DuplicateActiveSprintError);
    expect((await repo.get(second.id))?.status).toBe("planned");
  });

  it("never lets two concurrent start-sprint calls both succeed for the same workspace", async () => {
    const boardA = await makeSprintBoard("2026Q1S1");
    const boardB = await makeSprintBoard("2026Q1S2");
    const first = await repo.create({
      workspaceId,
      boardId: boardA.id,
      sprintIndex: 0,
      quarterLabel: "2026Q1",
      sprintNumberInQuarter: 1,
      code: "2026Q1S1",
      startDate: "2026-01-05",
      endDate: "2026-01-18",
    });
    const second = await repo.create({
      workspaceId,
      boardId: boardB.id,
      sprintIndex: 1,
      quarterLabel: "2026Q1",
      sprintNumberInQuarter: 2,
      code: "2026Q1S2",
      startDate: "2026-01-19",
      endDate: "2026-02-01",
    });

    const results = await Promise.allSettled([
      repo.updateStatus(first.id, "active"),
      repo.updateStatus(second.id, "active"),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(DuplicateActiveSprintError);

    const sprints = await repo.listByWorkspace(workspaceId);
    expect(sprints.filter((s) => s.status === "active")).toHaveLength(1);
  });
});
