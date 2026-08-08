import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type pg from "pg";
import { createPool } from "../db/pool.js";
import { runMigrations } from "../db/schema.js";
import { PostgresWorkspaceInvitationRepository } from "./postgres-workspace-invitation-repository.js";
import { DuplicateLiveInvitationError } from "./workspace-invitation-repository.js";

// Requires a reachable Postgres matching DATABASE_URL (defaults to the
// docker-compose `postgres` service) — run `docker compose up -d postgres`
// before `pnpm --filter @teampulse/api test`.
describe("PostgresWorkspaceInvitationRepository", () => {
  let pool: pg.Pool;
  let repo: PostgresWorkspaceInvitationRepository;
  let workspaceId: string;
  let userId: string;
  let inviterId: string;

  beforeAll(async () => {
    pool = createPool();
    await runMigrations(pool);
    repo = new PostgresWorkspaceInvitationRepository(pool);
  });

  beforeEach(async () => {
    await pool.query(
      "TRUNCATE tasks, notifications, workspace_invitations, workspace_members, workspaces, users RESTART IDENTITY CASCADE",
    );
    workspaceId = crypto.randomUUID();
    userId = crypto.randomUUID();
    inviterId = crypto.randomUUID();
    await pool.query(
      "INSERT INTO workspaces (id, name, key, next_ticket_number) VALUES ($1, 'Test', 'PGI', 1)",
      [workspaceId],
    );
    await pool.query(
      "INSERT INTO users (id, name, email) VALUES ($1, 'Alice', 'alice@example.com'), ($2, 'Admin', 'admin@example.com')",
      [userId, inviterId],
    );
  });

  afterAll(async () => {
    await pool.end();
  });

  it("creates an invitation", async () => {
    const invitation = await repo.create({ workspaceId, invitedUserId: userId, invitedByUserId: inviterId });

    expect(invitation).toMatchObject({ workspaceId, invitedUserId: userId, invitedByUserId: inviterId });
    expect(invitation.acceptedAt).toBeUndefined();
    expect(await repo.get(invitation.id)).toEqual(invitation);
  });

  it("throws DuplicateLiveInvitationError for a second live invitation to the same (workspace, user)", async () => {
    await repo.create({ workspaceId, invitedUserId: userId });

    await expect(repo.create({ workspaceId, invitedUserId: userId })).rejects.toThrow(DuplicateLiveInvitationError);
  });

  it("allows a new invitation once the previous one was accepted", async () => {
    const first = await repo.create({ workspaceId, invitedUserId: userId });
    await repo.accept(first.id);

    await expect(repo.create({ workspaceId, invitedUserId: userId })).resolves.toBeDefined();
  });

  it("allows a new invitation once the previous one was dismissed", async () => {
    const first = await repo.create({ workspaceId, invitedUserId: userId });
    await repo.dismiss(first.id);

    await expect(repo.create({ workspaceId, invitedUserId: userId })).resolves.toBeDefined();
  });

  it("accepts an invitation, setting acceptedAt", async () => {
    const invitation = await repo.create({ workspaceId, invitedUserId: userId });

    const accepted = await repo.accept(invitation.id);

    expect(accepted?.acceptedAt).toBeDefined();
  });

  it("accepting twice is idempotent — keeps the original acceptedAt", async () => {
    const invitation = await repo.create({ workspaceId, invitedUserId: userId });
    const first = await repo.accept(invitation.id);

    const second = await repo.accept(invitation.id);

    expect(second?.acceptedAt).toBe(first?.acceptedAt);
  });

  it("returns undefined when accepting a missing invitation", async () => {
    expect(await repo.accept(crypto.randomUUID())).toBeUndefined();
  });

  it("defers an invitation, setting promptedAt but leaving it live", async () => {
    const invitation = await repo.create({ workspaceId, invitedUserId: userId });

    const deferred = await repo.defer(invitation.id);

    expect(deferred?.promptedAt).toBeDefined();
    expect(deferred?.acceptedAt).toBeUndefined();
  });

  it("dismisses an invitation, setting dismissedAt", async () => {
    const invitation = await repo.create({ workspaceId, invitedUserId: userId });

    const dismissed = await repo.dismiss(invitation.id);

    expect(dismissed?.dismissedAt).toBeDefined();
  });
});
