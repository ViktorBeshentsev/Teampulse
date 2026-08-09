import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type pg from "pg";
import { createPool } from "../db/pool.js";
import { runMigrations } from "../db/schema.js";
import { PostgresWorkspaceMemberRepository } from "./postgres-workspace-member-repository.js";

// Requires a reachable Postgres matching DATABASE_URL (defaults to the
// docker-compose `postgres` service) — run `docker compose up -d postgres`
// before `pnpm --filter @teampulse/api test`.
describe("PostgresWorkspaceMemberRepository", () => {
  let pool: pg.Pool;
  let repo: PostgresWorkspaceMemberRepository;
  let workspaceId: string;
  let otherWorkspaceId: string;
  let userId: string;
  let otherUserId: string;

  beforeAll(async () => {
    pool = createPool();
    await runMigrations(pool);
    repo = new PostgresWorkspaceMemberRepository(pool);
  });

  beforeEach(async () => {
    await pool.query("TRUNCATE tasks, workspace_members, workspaces, users RESTART IDENTITY CASCADE");
    workspaceId = crypto.randomUUID();
    otherWorkspaceId = crypto.randomUUID();
    userId = crypto.randomUUID();
    otherUserId = crypto.randomUUID();
    await pool.query(
      "INSERT INTO workspaces (id, name, key, next_ticket_number) VALUES ($1, 'Test', 'PGM', 1), ($2, 'Other', 'PGO', 1)",
      [workspaceId, otherWorkspaceId],
    );
    await pool.query(
      "INSERT INTO users (id, name, email) VALUES ($1, 'Alice', 'alice@example.com'), ($2, 'Bob', 'bob@example.com')",
      [userId, otherUserId],
    );
  });

  afterAll(async () => {
    await pool.end();
  });

  it("reports not-a-member before any membership is added", async () => {
    expect(await repo.isMember(workspaceId, userId)).toBe(false);
  });

  it("adds a member and reports membership", async () => {
    await repo.addMember(workspaceId, userId);

    expect(await repo.isMember(workspaceId, userId)).toBe(true);
    expect(await repo.isMember(workspaceId, otherUserId)).toBe(false);
    expect(await repo.isMember(otherWorkspaceId, userId)).toBe(false);
  });

  it("is idempotent — adding the same membership twice does not error", async () => {
    await repo.addMember(workspaceId, userId);
    await repo.addMember(workspaceId, userId);

    expect(await repo.listWorkspaceIdsForUser(userId)).toEqual([workspaceId]);
  });

  it("lists every workspace id a user is a member of", async () => {
    await repo.addMember(workspaceId, userId);
    await repo.addMember(otherWorkspaceId, userId);
    await repo.addMember(workspaceId, otherUserId);

    const ids = await repo.listWorkspaceIdsForUser(userId);
    expect(ids.sort()).toEqual([otherWorkspaceId, workspaceId].sort());
  });

  it("returns an empty list for a user with no memberships", async () => {
    expect(await repo.listWorkspaceIdsForUser(userId)).toEqual([]);
  });

  it("removes an existing membership", async () => {
    await repo.addMember(workspaceId, userId);
    await repo.addMember(otherWorkspaceId, userId);

    await repo.removeMember(workspaceId, userId);

    expect(await repo.isMember(workspaceId, userId)).toBe(false);
    expect(await repo.isMember(otherWorkspaceId, userId)).toBe(true);
  });

  it("is idempotent — removing a non-member does not error", async () => {
    await expect(repo.removeMember(workspaceId, userId)).resolves.toBeUndefined();
    expect(await repo.isMember(workspaceId, userId)).toBe(false);
  });

  it("returns an empty list for a workspace with no members", async () => {
    expect(await repo.listUserIdsForWorkspace(workspaceId)).toEqual([]);
  });

  it("lists every user id who is a member of a workspace", async () => {
    await repo.addMember(workspaceId, userId);
    await repo.addMember(workspaceId, otherUserId);
    await repo.addMember(otherWorkspaceId, userId);

    const ids = await repo.listUserIdsForWorkspace(workspaceId);
    expect(ids.sort()).toEqual([otherUserId, userId].sort());
  });

  it("no longer lists a user for a workspace after removeMember", async () => {
    await repo.addMember(workspaceId, userId);
    await repo.addMember(workspaceId, otherUserId);

    await repo.removeMember(workspaceId, userId);

    expect(await repo.listUserIdsForWorkspace(workspaceId)).toEqual([otherUserId]);
  });
});
