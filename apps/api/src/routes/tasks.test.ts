import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import type { UserRole } from "@teampulse/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryBoardColumnRepository } from "../repositories/board-column-repository.js";
import { InMemoryBoardRepository } from "../repositories/board-repository.js";
import { InMemoryNotificationRepository } from "../repositories/notification-repository.js";
import { InMemorySprintRepository } from "../repositories/sprint-repository.js";
import { InMemoryTaskRepository } from "../repositories/task-repository.js";
import type { TaskRepository } from "../repositories/task-repository.js";
import { InMemoryUserRepository } from "../repositories/user-repository.js";
import { InMemoryWorkspaceMemberRepository } from "../repositories/workspace-member-repository.js";
import { InMemoryWorkspaceRepository } from "../repositories/workspace-repository.js";
import { taskRoutes } from "./tasks.js";
import type { TaskRouteDependencies } from "./tasks.js";

async function buildApp(taskRepositoryOverride?: TaskRepository) {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });

  const workspaceRepository = new InMemoryWorkspaceRepository();
  const boardRepository = new InMemoryBoardRepository();
  const boardColumnRepository = new InMemoryBoardColumnRepository();
  const sprintRepository = new InMemorySprintRepository();
  const taskRepository = taskRepositoryOverride ?? new InMemoryTaskRepository();
  const userRepository = new InMemoryUserRepository();
  const memberRepository = new InMemoryWorkspaceMemberRepository();
  const notificationRepository = new InMemoryNotificationRepository();

  const workspace = await workspaceRepository.create({ name: "TeamPulse", key: "TP" });
  const board = await boardRepository.create(workspace.id, { name: "Main" });
  const column = await boardColumnRepository.create(board.id, { label: "Todo" });
  const otherColumn = await boardColumnRepository.create(board.id, { label: "Done" });

  const deps: TaskRouteDependencies = {
    taskRepository,
    boardColumnRepository,
    boardRepository,
    workspaceRepository,
    sprintRepository,
    userRepository,
    memberRepository,
    notificationRepository,
  };
  await taskRoutes(app, deps);
  return {
    app,
    workspace,
    board,
    columnId: column.id,
    otherColumnId: otherColumn.id,
    taskRepository,
    boardRepository,
    boardColumnRepository,
    sprintRepository,
    userRepository,
    memberRepository,
    notificationRepository,
  };
}

// Signs an arbitrary sub — only safe for GET /tasks/mine, which never
// consults userRepository/memberRepository itself (it just matches
// assigneeId against the caller's own id). Every other route now resolves
// canAccessWorkspace, so use adminCookies/cookiesForRole for those.
function rawCookies(app: Awaited<ReturnType<typeof buildApp>>["app"], sub: string) {
  return { token: app.jwt.sign({ sub }) };
}

// The very first user InMemoryUserRepository ever creates becomes admin
// (see user-repository.ts) — used as the default authenticated caller for
// every test that doesn't specifically exercise role/membership restrictions,
// since admin bypasses membership entirely.
async function adminCookies(ctx: Awaited<ReturnType<typeof buildApp>>) {
  const existingAdmin = (await ctx.userRepository.list()).find((user) => user.role === "admin");
  const admin =
    existingAdmin ??
    (await ctx.userRepository.create({ name: "Admin", email: "admin@example.com", passwordHash: "h" }));
  return { token: ctx.app.jwt.sign({ sub: admin.id }) };
}

async function cookiesForRole(ctx: Awaited<ReturnType<typeof buildApp>>, role: UserRole) {
  await adminCookies(ctx);
  const user = await ctx.userRepository.create({ name: "Subject", email: "subject@example.com", passwordHash: "h" });
  await ctx.userRepository.setRole(user.id, role);
  return { token: ctx.app.jwt.sign({ sub: user.id }) };
}

// A regular user who is already a member of ctx.workspace — the baseline
// identity for tests exercising regular-user behavior on tasks that DO
// require membership (as opposed to cookiesForRole("regular"), which is a
// non-member and now gets 404'd by canAccessWorkspace before anything else).
async function memberCookies(ctx: Awaited<ReturnType<typeof buildApp>>) {
  const cookies = await cookiesForRole(ctx, "regular");
  const [regularUser] = (await ctx.userRepository.list()).filter((user) => user.role === "regular");
  await ctx.memberRepository.addMember(ctx.workspace.id, regularUser.id);
  return { cookies, userId: regularUser.id };
}

describe("task routes", () => {
  let ctx: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    ctx = await buildApp();
  });

  it("creates and lists a task", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json();
    expect(created.columnId).toBe(ctx.columnId);
    expect(created.key).toBe("TP-1");
    expect(created.priority).toBe("medium");

    const listRes = await ctx.app.inject({ method: "GET", url: "/tasks", cookies: await adminCookies(ctx) });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json()).toEqual([created]);
  });

  it("rejects an empty title", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "", columnId: ctx.columnId },
    });
    expect(res.statusCode).toBe(400);
  });

  it("rejects a create payload missing columnId", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Write docs" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("rejects a create payload with a nonexistent columnId", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Write docs", columnId: "00000000-0000-0000-0000-000000000000" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 404 for a missing task", async () => {
    const res = await ctx.app.inject({ method: "GET", url: "/tasks/missing", cookies: await adminCookies(ctx) });
    expect(res.statusCode).toBe(404);
  });

  it("returns 401 for GET /tasks/:id without authentication", async () => {
    const res = await ctx.app.inject({ method: "GET", url: "/tasks/missing" });
    expect(res.statusCode).toBe(401);
  });

  it("updates and deletes a task", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const { id } = createRes.json();

    const patchRes = await ctx.app.inject({
      method: "PATCH",
      url: `/tasks/${id}`,
      cookies: await adminCookies(ctx),
      payload: { columnId: ctx.otherColumnId },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().columnId).toBe(ctx.otherColumnId);

    const deleteRes = await ctx.app.inject({
      method: "DELETE",
      url: `/tasks/${id}`,
      cookies: await adminCookies(ctx),
    });
    expect(deleteRes.statusCode).toBe(204);

    const getRes = await ctx.app.inject({ method: "GET", url: `/tasks/${id}`, cookies: await adminCookies(ctx) });
    expect(getRes.statusCode).toBe(404);
  });

  it("returns the task for a valid id", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const created = createRes.json();

    const getRes = await ctx.app.inject({
      method: "GET",
      url: `/tasks/${created.id}`,
      cookies: await adminCookies(ctx),
    });

    expect(getRes.statusCode).toBe(200);
    expect(getRes.json()).toEqual(created);
  });

  it("returns the task for a valid key", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const created = createRes.json();

    const getRes = await ctx.app.inject({
      method: "GET",
      url: `/tasks/key/${created.key}`,
      cookies: await adminCookies(ctx),
    });

    expect(getRes.statusCode).toBe(200);
    expect(getRes.json()).toEqual(created);
  });

  it("returns 404 for a missing task key", async () => {
    const res = await ctx.app.inject({ method: "GET", url: "/tasks/key/NOPE-1", cookies: await adminCookies(ctx) });
    expect(res.statusCode).toBe(404);
  });

  it("resolves a task's board", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const { id } = createRes.json();

    const res = await ctx.app.inject({ method: "GET", url: `/tasks/${id}/board`, cookies: await adminCookies(ctx) });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual(ctx.board);
  });

  it("returns 404 for a task's board when the task is missing", async () => {
    const res = await ctx.app.inject({
      method: "GET",
      url: "/tasks/missing/board",
      cookies: await adminCookies(ctx),
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 404 for a task's board when the task has no columnId (an epic)", async () => {
    const epic = await ctx.taskRepository.create({
      title: "Epic",
      workspaceId: ctx.board.workspaceId,
      key: "TP-E1",
      isEpic: true,
    });

    const res = await ctx.app.inject({
      method: "GET",
      url: `/tasks/${epic.id}/board`,
      cookies: await adminCookies(ctx),
    });
    expect(res.statusCode).toBe(404);
  });

  describe("GET /tasks/mine", () => {
    // assigneeId must reference a real, non-admin member of the task's
    // workspace (see isAssignableMember in tasks.ts) — these tests need a
    // real registered+member user in place of a fictitious id.
    async function registerMember(ctx: Awaited<ReturnType<typeof buildApp>>) {
      // Ensure an admin already exists first — otherwise this would be the
      // very first user and get auto-promoted to admin itself (see
      // user-repository.ts), which would make it indistinguishable from the
      // adminCookies() caller used to make the assignment below.
      await adminCookies(ctx);
      const user = await ctx.userRepository.create({
        name: "Member",
        email: `member-${crypto.randomUUID()}@example.com`,
        passwordHash: "h",
      });
      await ctx.memberRepository.addMember(ctx.workspace.id, user.id);
      return user.id;
    }

    it("returns 401 without authentication", async () => {
      const res = await ctx.app.inject({ method: "GET", url: "/tasks/mine" });
      expect(res.statusCode).toBe(401);
    });

    it("returns only tasks assigned to the authenticated caller, each with its board/workspace attached", async () => {
      const me = await registerMember(ctx);
      const someoneElse = await registerMember(ctx);
      const mineRes = await ctx.app.inject({
        method: "POST",
        url: "/tasks",
        cookies: await adminCookies(ctx),
        payload: { title: "Mine", columnId: ctx.columnId, assigneeId: me },
      });
      const mine = mineRes.json();
      await ctx.app.inject({
        method: "POST",
        url: "/tasks",
        cookies: await adminCookies(ctx),
        payload: { title: "Someone else's", columnId: ctx.columnId, assigneeId: someoneElse },
      });

      const res = await ctx.app.inject({ method: "GET", url: "/tasks/mine", cookies: rawCookies(ctx.app, me) });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual([{ task: mine, board: ctx.board, workspace: ctx.workspace, sprint: null }]);
    });

    it("attaches sprint: null for a ticket on a backlog board", async () => {
      const me = await registerMember(ctx);
      const backlogBoard = await ctx.boardRepository.create(ctx.workspace.id, { name: "Backlog", type: "backlog" });
      const backlogColumn = await ctx.boardColumnRepository.create(backlogBoard.id, { label: "Backlog" });
      const createRes = await ctx.app.inject({
        method: "POST",
        url: "/tasks",
        cookies: await adminCookies(ctx),
        payload: { title: "Backlog ticket", columnId: backlogColumn.id, assigneeId: me },
      });
      const task = createRes.json();

      const res = await ctx.app.inject({ method: "GET", url: "/tasks/mine", cookies: rawCookies(ctx.app, me) });

      expect(res.json()).toEqual([{ task, board: backlogBoard, workspace: ctx.workspace, sprint: null }]);
    });

    it("attaches the paired sprint for a ticket on a sprint board", async () => {
      const me = await registerMember(ctx);
      const sprintBoard = await ctx.boardRepository.create(ctx.workspace.id, { name: "2026Q1S1", type: "sprint" });
      const sprintColumn = await ctx.boardColumnRepository.create(sprintBoard.id, { label: "Todo" });
      const sprint = await ctx.sprintRepository.create({
        workspaceId: ctx.workspace.id,
        boardId: sprintBoard.id,
        sprintIndex: 0,
        quarterLabel: "2026Q1",
        sprintNumberInQuarter: 1,
        code: "2026Q1S1",
        startDate: "2026-01-05",
        endDate: "2026-01-18",
      });
      const createRes = await ctx.app.inject({
        method: "POST",
        url: "/tasks",
        cookies: await adminCookies(ctx),
        payload: { title: "Sprint ticket", columnId: sprintColumn.id, assigneeId: me },
      });
      const task = createRes.json();

      const res = await ctx.app.inject({ method: "GET", url: "/tasks/mine", cookies: rawCookies(ctx.app, me) });

      expect(res.json()).toEqual([{ task, board: sprintBoard, workspace: ctx.workspace, sprint }]);
    });
  });

  it("rejects an invalid priority filter", async () => {
    const res = await ctx.app.inject({
      method: "GET",
      url: "/tasks?priority=bogus",
      cookies: await adminCookies(ctx),
    });
    expect(res.statusCode).toBe(400);
  });

  it("filters by priority", async () => {
    await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Low", columnId: ctx.columnId, priority: "low" },
    });
    const highRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "High", columnId: ctx.columnId, priority: "high" },
    });
    const high = highRes.json();

    const listRes = await ctx.app.inject({
      method: "GET",
      url: "/tasks?priority=high",
      cookies: await adminCookies(ctx),
    });
    expect(listRes.json()).toEqual([high]);
  });

  it("filters by boardId", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "In board", columnId: ctx.columnId },
    });
    const created = createRes.json();

    const listRes = await ctx.app.inject({
      method: "GET",
      url: `/tasks?boardId=${ctx.board.id}`,
      cookies: await adminCookies(ctx),
    });
    expect(listRes.json()).toEqual([created]);

    const otherBoardRes = await ctx.app.inject({
      method: "GET",
      url: "/tasks?boardId=00000000-0000-0000-0000-000000000000",
      cookies: await adminCookies(ctx),
    });
    expect(otherBoardRes.json()).toEqual({ error: "Board not found" });
  });

  it("filters by epicId", async () => {
    const epic = await ctx.taskRepository.create({
      title: "Epic",
      workspaceId: ctx.board.workspaceId,
      key: "TP-E1",
      isEpic: true,
    });
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Linked task", columnId: ctx.columnId },
    });
    const created = createRes.json();
    await ctx.app.inject({
      method: "PATCH",
      url: `/tasks/${created.id}`,
      cookies: await adminCookies(ctx),
      payload: { epicId: epic.id },
    });

    const listRes = await ctx.app.inject({
      method: "GET",
      url: `/tasks?epicId=${epic.id}`,
      cookies: await adminCookies(ctx),
    });
    const results = listRes.json();
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe(created.id);

    const noneRes = await ctx.app.inject({
      method: "GET",
      url: "/tasks?epicId=00000000-0000-0000-0000-000000000000",
      cookies: await adminCookies(ctx),
    });
    expect(noneRes.statusCode).toBe(404);
  });

  it("sets and clears a task's epicId via PATCH", async () => {
    const epic = await ctx.taskRepository.create({
      title: "Epic",
      workspaceId: ctx.board.workspaceId,
      key: "TP-E1",
      isEpic: true,
    });
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Task", columnId: ctx.columnId },
    });
    const { id } = createRes.json();

    const setRes = await ctx.app.inject({
      method: "PATCH",
      url: `/tasks/${id}`,
      cookies: await adminCookies(ctx),
      payload: { epicId: epic.id },
    });
    expect(setRes.json().epicId).toBe(epic.id);

    const clearRes = await ctx.app.inject({
      method: "PATCH",
      url: `/tasks/${id}`,
      cookies: await adminCookies(ctx),
      payload: { epicId: null },
    });
    expect(clearRes.json().epicId).toBeUndefined();
  });

  it("creates a subtask inheriting the parent's columnId and workspace, sharing the ticket-key sequence", async () => {
    const parentRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Parent task", columnId: ctx.columnId },
    });
    const parent = parentRes.json();

    const subtaskRes = await ctx.app.inject({
      method: "POST",
      url: `/tasks/${parent.id}/subtasks`,
      cookies: await adminCookies(ctx),
      payload: { title: "Subtask one" },
    });

    expect(subtaskRes.statusCode).toBe(201);
    const subtask = subtaskRes.json();
    expect(subtask).toMatchObject({
      title: "Subtask one",
      columnId: ctx.columnId,
      workspaceId: parent.workspaceId,
      parentTaskId: parent.id,
      key: "TP-2",
    });
  });

  it("creates a subtask in an explicitly given column instead of the parent's", async () => {
    const parentRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Parent task", columnId: ctx.columnId },
    });
    const parent = parentRes.json();

    const subtaskRes = await ctx.app.inject({
      method: "POST",
      url: `/tasks/${parent.id}/subtasks`,
      cookies: await adminCookies(ctx),
      payload: { title: "Subtask one", columnId: ctx.otherColumnId },
    });

    expect(subtaskRes.json().columnId).toBe(ctx.otherColumnId);
  });

  it("rejects an explicitly given columnId that belongs to a different workspace's board", async () => {
    const otherBoard = await ctx.boardRepository.create("99999999-9999-9999-9999-999999999999", {
      name: "Other board",
    });
    const otherColumn = await ctx.boardColumnRepository.create(otherBoard.id, { label: "Todo" });
    const parentRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Parent task", columnId: ctx.columnId },
    });
    const parent = parentRes.json();

    const res = await ctx.app.inject({
      method: "POST",
      url: `/tasks/${parent.id}/subtasks`,
      cookies: await adminCookies(ctx),
      payload: { title: "Subtask", columnId: otherColumn.id },
    });

    expect(res.statusCode).toBe(400);
  });

  it("returns 404 when creating a subtask under a missing parent", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/tasks/missing/subtasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Subtask" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 404 when creating a subtask under an epic", async () => {
    const epic = await ctx.taskRepository.create({
      title: "Epic",
      workspaceId: ctx.board.workspaceId,
      key: "TP-E1",
      isEpic: true,
    });

    const res = await ctx.app.inject({
      method: "POST",
      url: `/tasks/${epic.id}/subtasks`,
      cookies: await adminCookies(ctx),
      payload: { title: "Subtask" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 401 when creating a subtask without authentication", async () => {
    const parentRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Parent task", columnId: ctx.columnId },
    });
    const parent = parentRes.json();

    const res = await ctx.app.inject({
      method: "POST",
      url: `/tasks/${parent.id}/subtasks`,
      payload: { title: "Subtask" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("filters by parentTaskId", async () => {
    const parentRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Parent task", columnId: ctx.columnId },
    });
    const parent = parentRes.json();
    const subtaskRes = await ctx.app.inject({
      method: "POST",
      url: `/tasks/${parent.id}/subtasks`,
      cookies: await adminCookies(ctx),
      payload: { title: "Subtask" },
    });
    const subtask = subtaskRes.json();

    const listRes = await ctx.app.inject({
      method: "GET",
      url: `/tasks?parentTaskId=${parent.id}`,
      cookies: await adminCookies(ctx),
    });
    const results = listRes.json();
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe(subtask.id);
  });

  it("returns 404 when updating a missing task", async () => {
    const res = await ctx.app.inject({
      method: "PATCH",
      url: "/tasks/missing",
      cookies: await adminCookies(ctx),
      payload: { columnId: ctx.otherColumnId },
    });
    expect(res.statusCode).toBe(404);
  });

  it("rejects an update payload with a nonexistent columnId", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const { id } = createRes.json();

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/tasks/${id}`,
      cookies: await adminCookies(ctx),
      payload: { columnId: "00000000-0000-0000-0000-000000000000" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("rejects a PATCH columnId that belongs to a different workspace's board", async () => {
    const otherBoard = await ctx.boardRepository.create("99999999-9999-9999-9999-999999999999", {
      name: "Other board",
    });
    const otherColumn = await ctx.boardColumnRepository.create(otherBoard.id, { label: "Todo" });
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const { id } = createRes.json();

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/tasks/${id}`,
      cookies: await adminCookies(ctx),
      payload: { columnId: otherColumn.id },
    });
    expect(res.statusCode).toBe(400);
  });

  it("rejects an invalid update payload", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const { id } = createRes.json();

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/tasks/${id}`,
      cookies: await adminCookies(ctx),
      payload: {},
    });

    expect(res.statusCode).toBe(400);
  });

  it("allows a regular member to move a task between columns", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const { id } = createRes.json();
    const { cookies } = await memberCookies(ctx);

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/tasks/${id}`,
      cookies,
      payload: { columnId: ctx.otherColumnId },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().columnId).toBe(ctx.otherColumnId);
  });

  it("returns 404 when a regular non-member tries to move a task", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const { id } = createRes.json();

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/tasks/${id}`,
      cookies: await cookiesForRole(ctx, "regular"),
      payload: { columnId: ctx.otherColumnId },
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 403 when a regular member tries to change a field other than columnId", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const { id } = createRes.json();
    const { cookies } = await memberCookies(ctx);

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/tasks/${id}`,
      cookies,
      payload: { priority: "urgent" },
    });
    expect(res.statusCode).toBe(403);
  });

  it("returns 403 when a regular member's patch mixes columnId with another field", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const { id } = createRes.json();
    const { cookies } = await memberCookies(ctx);

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/tasks/${id}`,
      cookies,
      payload: { columnId: ctx.otherColumnId, priority: "urgent" },
    });
    expect(res.statusCode).toBe(403);
  });

  it("allows a moderator who is a member to change fields other than columnId", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const { id } = createRes.json();
    const moderatorCookies = await cookiesForRole(ctx, "moderator");
    const [moderator] = (await ctx.userRepository.list()).filter((user) => user.role === "moderator");
    await ctx.memberRepository.addMember(ctx.workspace.id, moderator.id);

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/tasks/${id}`,
      cookies: moderatorCookies,
      payload: { priority: "urgent" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().priority).toBe("urgent");
  });

  it("returns 404 when a moderator who isn't a member tries to patch a task", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const { id } = createRes.json();

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/tasks/${id}`,
      cookies: await cookiesForRole(ctx, "moderator"),
      payload: { priority: "urgent" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 404 when deleting a missing task", async () => {
    const res = await ctx.app.inject({
      method: "DELETE",
      url: "/tasks/missing",
      cookies: await adminCookies(ctx),
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 403 when a regular user tries to delete a task", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const { id } = createRes.json();

    const res = await ctx.app.inject({
      method: "DELETE",
      url: `/tasks/${id}`,
      cookies: await cookiesForRole(ctx, "regular"),
    });
    expect(res.statusCode).toBe(403);
  });

  it("allows a moderator who is a member to delete a task", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const { id } = createRes.json();
    const moderatorCookies = await cookiesForRole(ctx, "moderator");
    const [moderator] = (await ctx.userRepository.list()).filter((user) => user.role === "moderator");
    await ctx.memberRepository.addMember(ctx.workspace.id, moderator.id);

    const res = await ctx.app.inject({
      method: "DELETE",
      url: `/tasks/${id}`,
      cookies: moderatorCookies,
    });
    expect(res.statusCode).toBe(204);
  });

  it("returns 404 when a moderator who isn't a member tries to delete a task", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const { id } = createRes.json();

    const res = await ctx.app.inject({
      method: "DELETE",
      url: `/tasks/${id}`,
      cookies: await cookiesForRole(ctx, "moderator"),
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 401 when creating a task without authentication", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    expect(res.statusCode).toBe(401);
  });

  it("returns 401 when updating a task without authentication", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const { id } = createRes.json();

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/tasks/${id}`,
      payload: { columnId: ctx.otherColumnId },
    });

    expect(res.statusCode).toBe(401);
  });

  it("returns 401 when deleting a task without authentication", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(ctx),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const { id } = createRes.json();

    const res = await ctx.app.inject({ method: "DELETE", url: `/tasks/${id}` });

    expect(res.statusCode).toBe(401);
  });

  it("propagates a non-validation error instead of swallowing it", async () => {
    const failingRepository: TaskRepository = {
      list: async () => [],
      get: async () => undefined,
      findByKey: async () => undefined,
      create: async () => {
        throw new Error("boom");
      },
      update: async () => undefined,
      remove: async () => false,
      linkGithubIssue: async () => undefined,
    };
    const failing = await buildApp(failingRepository);

    const res = await failing.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: await adminCookies(failing),
      payload: { title: "Write docs", columnId: failing.columnId },
    });

    expect(res.statusCode).toBe(500);
  });

  describe("membership-based access control", () => {
    it("hides the task list, a single task, and its board from a regular non-member", async () => {
      const createRes = await ctx.app.inject({
        method: "POST",
        url: "/tasks",
        cookies: await adminCookies(ctx),
        payload: { title: "Write docs", columnId: ctx.columnId },
      });
      const created = createRes.json();
      const nonMemberCookies = await cookiesForRole(ctx, "regular");

      const listRes = await ctx.app.inject({ method: "GET", url: "/tasks", cookies: nonMemberCookies });
      expect(listRes.json()).toEqual([]);

      const getRes = await ctx.app.inject({
        method: "GET",
        url: `/tasks/${created.id}`,
        cookies: nonMemberCookies,
      });
      expect(getRes.statusCode).toBe(404);

      const keyRes = await ctx.app.inject({
        method: "GET",
        url: `/tasks/key/${created.key}`,
        cookies: nonMemberCookies,
      });
      expect(keyRes.statusCode).toBe(404);

      const boardRes = await ctx.app.inject({
        method: "GET",
        url: `/tasks/${created.id}/board`,
        cookies: nonMemberCookies,
      });
      expect(boardRes.statusCode).toBe(404);

      const boardListRes = await ctx.app.inject({
        method: "GET",
        url: `/tasks?boardId=${ctx.board.id}`,
        cookies: nonMemberCookies,
      });
      expect(boardListRes.statusCode).toBe(404);
    });

    it("shows tasks to a regular user once they're a member of the workspace", async () => {
      const createRes = await ctx.app.inject({
        method: "POST",
        url: "/tasks",
        cookies: await adminCookies(ctx),
        payload: { title: "Write docs", columnId: ctx.columnId },
      });
      const created = createRes.json();
      const { cookies } = await memberCookies(ctx);

      const listRes = await ctx.app.inject({ method: "GET", url: "/tasks", cookies });
      expect(listRes.json()).toEqual([created]);

      const getRes = await ctx.app.inject({ method: "GET", url: `/tasks/${created.id}`, cookies });
      expect(getRes.statusCode).toBe(200);
    });

    it("hides tasks from a moderator who isn't a member", async () => {
      const createRes = await ctx.app.inject({
        method: "POST",
        url: "/tasks",
        cookies: await adminCookies(ctx),
        payload: { title: "Write docs", columnId: ctx.columnId },
      });
      const created = createRes.json();

      const getRes = await ctx.app.inject({
        method: "GET",
        url: `/tasks/${created.id}`,
        cookies: await cookiesForRole(ctx, "moderator"),
      });
      expect(getRes.statusCode).toBe(404);
    });

    it("shows tasks to a moderator once they're a member — only admin bypasses membership", async () => {
      const createRes = await ctx.app.inject({
        method: "POST",
        url: "/tasks",
        cookies: await adminCookies(ctx),
        payload: { title: "Write docs", columnId: ctx.columnId },
      });
      const created = createRes.json();
      const moderatorCookies = await cookiesForRole(ctx, "moderator");
      const [moderator] = (await ctx.userRepository.list()).filter((user) => user.role === "moderator");
      await ctx.memberRepository.addMember(ctx.workspace.id, moderator.id);

      const getRes = await ctx.app.inject({
        method: "GET",
        url: `/tasks/${created.id}`,
        cookies: moderatorCookies,
      });
      expect(getRes.statusCode).toBe(200);
    });

    it("rejects creating a task in a workspace the regular caller isn't a member of", async () => {
      const res = await ctx.app.inject({
        method: "POST",
        url: "/tasks",
        cookies: await cookiesForRole(ctx, "regular"),
        payload: { title: "Write docs", columnId: ctx.columnId },
      });
      expect(res.statusCode).toBe(400);
    });

    it("allows creating a task once the regular caller is a member", async () => {
      const { cookies } = await memberCookies(ctx);

      const res = await ctx.app.inject({
        method: "POST",
        url: "/tasks",
        cookies,
        payload: { title: "Write docs", columnId: ctx.columnId },
      });
      expect(res.statusCode).toBe(201);
    });

    it("hides a parent task's epicId/parentTaskId filters, and its subtasks endpoint, from a non-member", async () => {
      const epic = await ctx.taskRepository.create({
        title: "Epic",
        workspaceId: ctx.board.workspaceId,
        key: "TP-E1",
        isEpic: true,
      });
      const parentRes = await ctx.app.inject({
        method: "POST",
        url: "/tasks",
        cookies: await adminCookies(ctx),
        payload: { title: "Parent task", columnId: ctx.columnId },
      });
      const parent = parentRes.json();
      const nonMemberCookies = await cookiesForRole(ctx, "regular");

      const epicFilterRes = await ctx.app.inject({
        method: "GET",
        url: `/tasks?epicId=${epic.id}`,
        cookies: nonMemberCookies,
      });
      expect(epicFilterRes.statusCode).toBe(404);

      const parentFilterRes = await ctx.app.inject({
        method: "GET",
        url: `/tasks?parentTaskId=${parent.id}`,
        cookies: nonMemberCookies,
      });
      expect(parentFilterRes.statusCode).toBe(404);

      const subtaskRes = await ctx.app.inject({
        method: "POST",
        url: `/tasks/${parent.id}/subtasks`,
        cookies: nonMemberCookies,
        payload: { title: "Subtask" },
      });
      expect(subtaskRes.statusCode).toBe(404);
    });
  });

  describe("task-assignment side effects", () => {
    // assigneeId must reference a real, non-admin member of the task's
    // workspace (see isAssignableMember in tasks.ts) — these tests need a
    // real registered+member user rather than a fictitious id.
    async function registerMember(ctx: Awaited<ReturnType<typeof buildApp>>) {
      // Ensure an admin already exists first — otherwise this would be the
      // very first user and get auto-promoted to admin itself (see
      // user-repository.ts), which would make it indistinguishable from the
      // adminCookies() caller used to make the assignment below.
      await adminCookies(ctx);
      const user = await ctx.userRepository.create({
        name: "Assignee",
        email: `assignee-${crypto.randomUUID()}@example.com`,
        passwordHash: "h",
      });
      await ctx.memberRepository.addMember(ctx.workspace.id, user.id);
      return user.id;
    }

    it("creates a task_assigned notification when assigned to an existing member on create", async () => {
      const assigneeId = await registerMember(ctx);

      const createRes = await ctx.app.inject({
        method: "POST",
        url: "/tasks",
        cookies: await adminCookies(ctx),
        payload: { title: "Write docs", columnId: ctx.columnId, assigneeId },
      });
      const created = createRes.json();

      const notifications = await ctx.notificationRepository.listUnreadForUser(assigneeId);
      expect(notifications).toHaveLength(1);
      expect(notifications[0]).toMatchObject({ type: "task_assigned", taskId: created.id });
    });

    it("creates a notification when reassigned to an existing member via PATCH", async () => {
      const assigneeId = await registerMember(ctx);
      const createRes = await ctx.app.inject({
        method: "POST",
        url: "/tasks",
        cookies: await adminCookies(ctx),
        payload: { title: "Write docs", columnId: ctx.columnId },
      });
      const { id } = createRes.json();

      await ctx.app.inject({
        method: "PATCH",
        url: `/tasks/${id}`,
        cookies: await adminCookies(ctx),
        payload: { assigneeId },
      });

      const notifications = await ctx.notificationRepository.listUnreadForUser(assigneeId);
      expect(notifications).toHaveLength(1);
      expect(notifications[0]).toMatchObject({ type: "task_assigned", taskId: id });
    });

    it("does not self-notify, but does succeed, when the caller assigns a task to themselves", async () => {
      const admin = await adminCookies(ctx);
      const [adminUser] = (await ctx.userRepository.list()).filter((user) => user.role === "admin");

      const res = await ctx.app.inject({
        method: "POST",
        url: "/tasks",
        cookies: admin,
        payload: { title: "Write docs", columnId: ctx.columnId, assigneeId: adminUser.id },
      });

      // Self-assignment always succeeds, even for an admin who is otherwise
      // never assignable — only being assigned *by someone else* is restricted.
      expect(res.statusCode).toBe(201);
      const notifications = await ctx.notificationRepository.listUnreadForUser(adminUser.id);
      expect(notifications).toHaveLength(0);
    });

    it("creates a notification for a subtask assigned to an existing member", async () => {
      const assigneeId = await registerMember(ctx);
      const parentRes = await ctx.app.inject({
        method: "POST",
        url: "/tasks",
        cookies: await adminCookies(ctx),
        payload: { title: "Parent task", columnId: ctx.columnId },
      });
      const parent = parentRes.json();

      const subtaskRes = await ctx.app.inject({
        method: "POST",
        url: `/tasks/${parent.id}/subtasks`,
        cookies: await adminCookies(ctx),
        payload: { title: "Subtask", assigneeId },
      });
      const subtask = subtaskRes.json();

      const notifications = await ctx.notificationRepository.listUnreadForUser(assigneeId);
      expect(notifications).toHaveLength(1);
      expect(notifications[0]).toMatchObject({ type: "task_assigned", taskId: subtask.id });
    });
  });

  describe("assignee validation", () => {
    async function registerOutsider(ctx: Awaited<ReturnType<typeof buildApp>>) {
      // Ensure an admin already exists first — otherwise this would be the
      // very first user and get auto-promoted to admin itself (see
      // user-repository.ts), which would make it indistinguishable from the
      // adminCookies() caller used below.
      await adminCookies(ctx);
      return ctx.userRepository.create({
        name: "Outsider",
        email: `outsider-${crypto.randomUUID()}@example.com`,
        passwordHash: "h",
      });
    }

    it("rejects POST /tasks with an assigneeId that references no user at all", async () => {
      const res = await ctx.app.inject({
        method: "POST",
        url: "/tasks",
        cookies: await adminCookies(ctx),
        payload: {
          title: "Write docs",
          columnId: ctx.columnId,
          assigneeId: "60000000-0000-0000-0000-000000000006",
        },
      });
      expect(res.statusCode).toBe(400);
    });

    it("rejects POST /tasks with an assigneeId that is a real user but not a workspace member", async () => {
      const outsider = await registerOutsider(ctx);

      const res = await ctx.app.inject({
        method: "POST",
        url: "/tasks",
        cookies: await adminCookies(ctx),
        payload: { title: "Write docs", columnId: ctx.columnId, assigneeId: outsider.id },
      });
      expect(res.statusCode).toBe(400);
    });

    it("rejects POST /tasks with an assigneeId that is an admin (even one who is separately a member)", async () => {
      await adminCookies(ctx);
      const otherAdmin = await ctx.userRepository.create({
        name: "Other Admin",
        email: `other-admin-${crypto.randomUUID()}@example.com`,
        passwordHash: "h",
      });
      await ctx.userRepository.setRole(otherAdmin.id, "admin");
      await ctx.memberRepository.addMember(ctx.workspace.id, otherAdmin.id);

      const res = await ctx.app.inject({
        method: "POST",
        url: "/tasks",
        cookies: await adminCookies(ctx),
        payload: { title: "Write docs", columnId: ctx.columnId, assigneeId: otherAdmin.id },
      });
      expect(res.statusCode).toBe(400);
    });

    it("rejects POST /tasks/:id/subtasks with a non-member assigneeId", async () => {
      const outsider = await registerOutsider(ctx);
      const parentRes = await ctx.app.inject({
        method: "POST",
        url: "/tasks",
        cookies: await adminCookies(ctx),
        payload: { title: "Parent task", columnId: ctx.columnId },
      });
      const parent = parentRes.json();

      const res = await ctx.app.inject({
        method: "POST",
        url: `/tasks/${parent.id}/subtasks`,
        cookies: await adminCookies(ctx),
        payload: { title: "Subtask", assigneeId: outsider.id },
      });
      expect(res.statusCode).toBe(400);
    });

    it("rejects PATCH /tasks/:id reassignment to a non-member", async () => {
      const outsider = await registerOutsider(ctx);
      const createRes = await ctx.app.inject({
        method: "POST",
        url: "/tasks",
        cookies: await adminCookies(ctx),
        payload: { title: "Write docs", columnId: ctx.columnId },
      });
      const { id } = createRes.json();

      const res = await ctx.app.inject({
        method: "PATCH",
        url: `/tasks/${id}`,
        cookies: await adminCookies(ctx),
        payload: { assigneeId: outsider.id },
      });
      expect(res.statusCode).toBe(400);
    });

    it("still allows unassigning (assigneeId: null) unconditionally", async () => {
      await adminCookies(ctx);
      const member = await ctx.userRepository.create({
        name: "Member",
        email: `member-${crypto.randomUUID()}@example.com`,
        passwordHash: "h",
      });
      await ctx.memberRepository.addMember(ctx.workspace.id, member.id);
      const createRes = await ctx.app.inject({
        method: "POST",
        url: "/tasks",
        cookies: await adminCookies(ctx),
        payload: { title: "Write docs", columnId: ctx.columnId, assigneeId: member.id },
      });
      const { id } = createRes.json();

      const res = await ctx.app.inject({
        method: "PATCH",
        url: `/tasks/${id}`,
        cookies: await adminCookies(ctx),
        payload: { assigneeId: null },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().assigneeId).toBeUndefined();
    });
  });
});
