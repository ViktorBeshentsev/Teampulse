import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type pg from "pg";
import { createPool } from "../db/pool.js";
import { runMigrations } from "../db/schema.js";
import { DuplicateWorkspaceKeyError } from "./workspace-repository.js";
import { PostgresWorkspaceRepository } from "./postgres-workspace-repository.js";

// Requires a reachable Postgres matching DATABASE_URL (defaults to the
// docker-compose `postgres` service) — run `docker compose up -d postgres`
// before `pnpm --filter @teampulse/api test`.
describe("PostgresWorkspaceRepository", () => {
  let pool: pg.Pool;
  let repo: PostgresWorkspaceRepository;

  beforeAll(async () => {
    pool = createPool();
    await runMigrations(pool);
    repo = new PostgresWorkspaceRepository(pool);
  });

  beforeEach(async () => {
    await pool.query("TRUNCATE tasks, board_columns, boards, workspaces RESTART IDENTITY CASCADE");
  });

  afterAll(async () => {
    await pool.end();
  });

  it("creates a workspace and lists it", async () => {
    const workspace = await repo.create({ name: "TeamPulse", key: "TP" });

    expect(workspace.name).toBe("TeamPulse");
    expect(workspace.key).toBe("TP");
    expect(await repo.list()).toEqual([workspace]);
  });

  it("gets a workspace by id", async () => {
    const workspace = await repo.create({ name: "TeamPulse", key: "TP" });

    expect(await repo.get(workspace.id)).toEqual(workspace);
    expect(await repo.get("00000000-0000-0000-0000-000000000000")).toBeUndefined();
  });

  it("rejects creating a workspace with a duplicate key", async () => {
    await repo.create({ name: "TeamPulse", key: "TP" });

    await expect(repo.create({ name: "Other", key: "TP" })).rejects.toThrow(DuplicateWorkspaceKeyError);
  });

  it("updates a workspace's name and key", async () => {
    const workspace = await repo.create({ name: "TeamPulse", key: "TP" });

    const updated = await repo.update(workspace.id, { name: "Renamed", key: "NEW" });

    expect(updated?.name).toBe("Renamed");
    expect(updated?.key).toBe("NEW");
  });

  it("rejects updating a workspace's key to one already in use", async () => {
    await repo.create({ name: "First", key: "AAA" });
    const second = await repo.create({ name: "Second", key: "BBB" });

    await expect(repo.update(second.id, { key: "AAA" })).rejects.toThrow(DuplicateWorkspaceKeyError);
  });

  it("returns undefined when updating a missing workspace", async () => {
    expect(
      await repo.update("00000000-0000-0000-0000-000000000000", { name: "Renamed" }),
    ).toBeUndefined();
  });

  it("sets and clears a workspace's description", async () => {
    const workspace = await repo.create({ name: "TeamPulse", key: "TP" });
    expect(workspace.description).toBeUndefined();

    const withDescription = await repo.update(workspace.id, { description: "What this team does" });
    expect(withDescription?.description).toBe("What this team does");

    const cleared = await repo.update(workspace.id, { description: null });
    expect(cleared?.description).toBeUndefined();
  });

  it("removes a workspace, cascading to its boards and columns", async () => {
    const workspace = await repo.create({ name: "TeamPulse", key: "TP" });
    await pool.query("INSERT INTO boards (id, workspace_id, name, position) VALUES ($1, $2, 'Main', 0)", [
      crypto.randomUUID(),
      workspace.id,
    ]);

    expect(await repo.remove(workspace.id)).toBe(true);
    expect(await repo.remove(workspace.id)).toBe(false);
    const { rows } = await pool.query("SELECT * FROM boards WHERE workspace_id = $1", [workspace.id]);
    expect(rows).toHaveLength(0);
  });

  it("reserves sequential ticket numbers atomically", async () => {
    const workspace = await repo.create({ name: "TeamPulse", key: "TP" });

    expect(await repo.reserveNextTicketNumber(workspace.id)).toEqual({ workspaceKey: "TP", number: 1 });
    expect(await repo.reserveNextTicketNumber(workspace.id)).toEqual({ workspaceKey: "TP", number: 2 });

    // Concurrent calls must never hand out the same number.
    const [a, b, c] = await Promise.all([
      repo.reserveNextTicketNumber(workspace.id),
      repo.reserveNextTicketNumber(workspace.id),
      repo.reserveNextTicketNumber(workspace.id),
    ]);
    expect(new Set([a, b, c].map((r) => r?.number)).size).toBe(3);
  });

  it("returns undefined when reserving a ticket number for a missing workspace", async () => {
    expect(await repo.reserveNextTicketNumber("00000000-0000-0000-0000-000000000000")).toBeUndefined();
  });
});
