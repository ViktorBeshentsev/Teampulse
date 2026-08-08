import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type pg from "pg";
import { createPool } from "../db/pool.js";
import { runMigrations } from "../db/schema.js";
import { PostgresNotificationRepository } from "./postgres-notification-repository.js";

// Requires a reachable Postgres matching DATABASE_URL (defaults to the
// docker-compose `postgres` service) — run `docker compose up -d postgres`
// before `pnpm --filter @teampulse/api test`.
describe("PostgresNotificationRepository", () => {
  let pool: pg.Pool;
  let repo: PostgresNotificationRepository;
  let userId: string;
  let otherUserId: string;
  let invitationId: string;
  let taskId: string;

  beforeAll(async () => {
    pool = createPool();
    await runMigrations(pool);
    repo = new PostgresNotificationRepository(pool);
  });

  beforeEach(async () => {
    await pool.query(
      "TRUNCATE tasks, notifications, workspace_invitations, workspace_members, board_columns, boards, workspaces, users RESTART IDENTITY CASCADE",
    );
    userId = crypto.randomUUID();
    otherUserId = crypto.randomUUID();
    await pool.query(
      "INSERT INTO users (id, name, email) VALUES ($1, 'Alice', 'alice@example.com'), ($2, 'Bob', 'bob@example.com')",
      [userId, otherUserId],
    );

    const workspaceId = crypto.randomUUID();
    const boardId = crypto.randomUUID();
    const columnId = crypto.randomUUID();
    await pool.query(
      "INSERT INTO workspaces (id, name, key, next_ticket_number) VALUES ($1, 'Test', 'PGN', 1)",
      [workspaceId],
    );
    await pool.query("INSERT INTO boards (id, workspace_id, name, position) VALUES ($1, $2, 'Main', 0)", [
      boardId,
      workspaceId,
    ]);
    await pool.query("INSERT INTO board_columns (id, board_id, label, position) VALUES ($1, $2, 'Todo', 0)", [
      columnId,
      boardId,
    ]);
    taskId = crypto.randomUUID();
    await pool.query(
      "INSERT INTO tasks (id, title, status, workspace_id, column_id, key) VALUES ($1, 'Write docs', 'todo', $2, $3, 'PGN-1')",
      [taskId, workspaceId, columnId],
    );

    invitationId = crypto.randomUUID();
    await pool.query(
      "INSERT INTO workspace_invitations (id, workspace_id, invited_user_id) VALUES ($1, $2, $3)",
      [invitationId, workspaceId, userId],
    );
  });

  afterAll(async () => {
    await pool.end();
  });

  it("creates a workspace_invitation notification", async () => {
    const notification = await repo.create({ userId, type: "workspace_invitation", invitationId });

    expect(notification).toMatchObject({ userId, type: "workspace_invitation", invitationId });
    expect(await repo.get(notification.id)).toEqual(notification);
  });

  it("creates a task_assigned notification", async () => {
    const notification = await repo.create({ userId, type: "task_assigned", taskId });

    expect(notification).toMatchObject({ userId, type: "task_assigned", taskId });
  });

  it("lists only a user's own unread notifications, newest first", async () => {
    const first = await repo.create({ userId, type: "task_assigned", taskId });
    const second = await repo.create({ userId, type: "workspace_invitation", invitationId });
    await repo.create({ userId: otherUserId, type: "task_assigned", taskId });

    const list = await repo.listUnreadForUser(userId);

    expect(list.map((n) => n.id)).toEqual([second.id, first.id]);
  });

  it("excludes read notifications from the unread list", async () => {
    const notification = await repo.create({ userId, type: "task_assigned", taskId });
    await repo.markRead(notification.id);

    expect(await repo.listUnreadForUser(userId)).toEqual([]);
  });

  it("marks a single notification read", async () => {
    const notification = await repo.create({ userId, type: "task_assigned", taskId });

    const updated = await repo.markRead(notification.id);

    expect(updated?.readAt).toBeDefined();
  });

  it("marks all of a user's unread notifications read, leaving other users' untouched", async () => {
    await repo.create({ userId, type: "task_assigned", taskId });
    await repo.create({ userId, type: "workspace_invitation", invitationId });
    const otherUsersNotification = await repo.create({ userId: otherUserId, type: "task_assigned", taskId });

    await repo.markAllReadForUser(userId);

    expect(await repo.listUnreadForUser(userId)).toEqual([]);
    expect((await repo.get(otherUsersNotification.id))?.readAt).toBeUndefined();
  });

  it("marks the notification linked to an invitation read", async () => {
    const notification = await repo.create({ userId, type: "workspace_invitation", invitationId });

    await repo.markReadByInvitationId(invitationId);

    expect(await repo.get(notification.id)).toMatchObject({ readAt: expect.any(String) });
  });
});
