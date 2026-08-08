import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import type { UserRole } from "@teampulse/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryBoardColumnRepository } from "../repositories/board-column-repository.js";
import { InMemoryBoardRepository } from "../repositories/board-repository.js";
import { InMemoryTaskRepository } from "../repositories/task-repository.js";
import type { TaskRepository } from "../repositories/task-repository.js";
import { InMemoryUserRepository } from "../repositories/user-repository.js";
import { InMemoryWorkspaceMemberRepository } from "../repositories/workspace-member-repository.js";
import { boardColumnRoutes } from "./board-columns.js";

const WORKSPACE_ID = "55555555-5555-5555-5555-555555555555";

async function buildApp(taskRepository: TaskRepository = new InMemoryTaskRepository()) {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
  const userRepository = new InMemoryUserRepository();
  const boardRepository = new InMemoryBoardRepository();
  const memberRepository = new InMemoryWorkspaceMemberRepository();
  await boardColumnRoutes(
    app,
    new InMemoryBoardColumnRepository(),
    taskRepository,
    userRepository,
    boardRepository,
    memberRepository,
  );
  const board = await boardRepository.create(WORKSPACE_ID, { name: "Board" });
  return { app, userRepository, boardRepository, memberRepository, boardId: board.id };
}

// The very first user InMemoryUserRepository ever creates becomes admin
// (see user-repository.ts) — used as the default authenticated caller for
// every test that doesn't specifically exercise role restrictions.
async function authCookies(ctx: Awaited<ReturnType<typeof buildApp>>) {
  const existingAdmin = (await ctx.userRepository.list()).find((user) => user.role === "admin");
  const admin =
    existingAdmin ??
    (await ctx.userRepository.create({ name: "Admin", email: "admin@example.com", passwordHash: "h" }));
  return { token: ctx.app.jwt.sign({ sub: admin.id }) };
}

async function cookiesForRole(ctx: Awaited<ReturnType<typeof buildApp>>, role: UserRole) {
  await authCookies(ctx);
  const user = await ctx.userRepository.create({ name: "Subject", email: "subject@example.com", passwordHash: "h" });
  await ctx.userRepository.setRole(user.id, role);
  return { token: ctx.app.jwt.sign({ sub: user.id }) };
}

describe("board column routes", () => {
  let ctx: Awaited<ReturnType<typeof buildApp>>;
  let app: Awaited<ReturnType<typeof buildApp>>["app"];

  beforeEach(async () => {
    ctx = await buildApp();
    app = ctx.app;
  });

  it("creates and lists columns for a board", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/boards/${ctx.boardId}/columns`,
      cookies: await authCookies(ctx),
      payload: { label: "Todo" },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json();
    expect(created).toMatchObject({ label: "Todo", boardId: ctx.boardId, position: 0 });

    const listRes = await app.inject({
      method: "GET",
      url: `/boards/${ctx.boardId}/columns`,
      cookies: await authCookies(ctx),
    });
    expect(listRes.json()).toEqual([created]);
  });

  it("returns 401 for GET /boards/:boardId/columns without authentication", async () => {
    const res = await app.inject({ method: "GET", url: `/boards/${ctx.boardId}/columns` });
    expect(res.statusCode).toBe(401);
  });

  it("returns 404 for GET /boards/:boardId/columns on a missing board", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/boards/missing/columns",
      cookies: await authCookies(ctx),
    });
    expect(res.statusCode).toBe(404);
  });

  it("rejects an empty label", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/boards/${ctx.boardId}/columns`,
      cookies: await authCookies(ctx),
      payload: { label: "" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 401 when creating a column without authentication", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/boards/${ctx.boardId}/columns`,
      payload: { label: "Todo" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("returns 403 when a regular user tries to create a column", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/boards/${ctx.boardId}/columns`,
      cookies: await cookiesForRole(ctx, "regular"),
      payload: { label: "Todo" },
    });
    expect(res.statusCode).toBe(403);
  });

  it("renames and repositions a column", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/boards/${ctx.boardId}/columns`,
      cookies: await authCookies(ctx),
      payload: { label: "Todo" },
    });
    const { id } = createRes.json();

    const patchRes = await app.inject({
      method: "PATCH",
      url: `/board-columns/${id}`,
      cookies: await authCookies(ctx),
      payload: { label: "Renamed", position: 2 },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json()).toMatchObject({ label: "Renamed", position: 2 });
  });

  it("returns 404 when renaming a missing column", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: "/board-columns/missing",
      cookies: await authCookies(ctx),
      payload: { label: "Renamed" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 403 when a regular user tries to rename a column", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/boards/${ctx.boardId}/columns`,
      cookies: await authCookies(ctx),
      payload: { label: "Todo" },
    });
    const { id } = createRes.json();

    const res = await app.inject({
      method: "PATCH",
      url: `/board-columns/${id}`,
      cookies: await cookiesForRole(ctx, "regular"),
      payload: { label: "Renamed" },
    });
    expect(res.statusCode).toBe(403);
  });

  it("returns 401 when renaming a column without authentication", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/boards/${ctx.boardId}/columns`,
      cookies: await authCookies(ctx),
      payload: { label: "Todo" },
    });
    const { id } = createRes.json();

    const res = await app.inject({
      method: "PATCH",
      url: `/board-columns/${id}`,
      payload: { label: "Renamed" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("deletes an empty column", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/boards/${ctx.boardId}/columns`,
      cookies: await authCookies(ctx),
      payload: { label: "Todo" },
    });
    const { id } = createRes.json();

    const deleteRes = await app.inject({
      method: "DELETE",
      url: `/board-columns/${id}`,
      cookies: await authCookies(ctx),
    });
    expect(deleteRes.statusCode).toBe(204);
  });

  it("blocks deleting a column that still has tasks", async () => {
    const taskRepository = new InMemoryTaskRepository();
    const withTasks = await buildApp(taskRepository);
    const createRes = await withTasks.app.inject({
      method: "POST",
      url: `/boards/${withTasks.boardId}/columns`,
      cookies: await authCookies(withTasks),
      payload: { label: "Todo" },
    });
    const column = createRes.json();
    await taskRepository.create({
      title: "In progress ticket",
      columnId: column.id,
      workspaceId: WORKSPACE_ID,
      key: "TP-1",
    });

    const res = await withTasks.app.inject({
      method: "DELETE",
      url: `/board-columns/${column.id}`,
      cookies: await authCookies(withTasks),
    });
    expect(res.statusCode).toBe(409);
  });

  it("returns 404 when deleting a missing column", async () => {
    const res = await app.inject({
      method: "DELETE",
      url: "/board-columns/missing",
      cookies: await authCookies(ctx),
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 403 when a regular user tries to delete a column", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/boards/${ctx.boardId}/columns`,
      cookies: await authCookies(ctx),
      payload: { label: "Todo" },
    });
    const { id } = createRes.json();

    const res = await app.inject({
      method: "DELETE",
      url: `/board-columns/${id}`,
      cookies: await cookiesForRole(ctx, "regular"),
    });
    expect(res.statusCode).toBe(403);
  });

  it("returns 401 when deleting a column without authentication", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/boards/${ctx.boardId}/columns`,
      cookies: await authCookies(ctx),
      payload: { label: "Todo" },
    });
    const { id } = createRes.json();

    const res = await app.inject({ method: "DELETE", url: `/board-columns/${id}` });
    expect(res.statusCode).toBe(401);
  });

  describe("membership-based access control", () => {
    it("hides a board's columns from a regular user who isn't a member of its workspace", async () => {
      const regularCookies = await cookiesForRole(ctx, "regular");

      const res = await app.inject({
        method: "GET",
        url: `/boards/${ctx.boardId}/columns`,
        cookies: regularCookies,
      });
      expect(res.statusCode).toBe(404);
    });

    it("shows a board's columns to a regular user once they're a member of its workspace", async () => {
      const regularCookies = await cookiesForRole(ctx, "regular");
      const [regularUser] = (await ctx.userRepository.list()).filter((user) => user.role === "regular");
      await ctx.memberRepository.addMember(WORKSPACE_ID, regularUser.id);

      const res = await app.inject({
        method: "GET",
        url: `/boards/${ctx.boardId}/columns`,
        cookies: regularCookies,
      });
      expect(res.statusCode).toBe(200);
    });

    it("hides a board's columns from a moderator who isn't a member", async () => {
      const res = await app.inject({
        method: "GET",
        url: `/boards/${ctx.boardId}/columns`,
        cookies: await cookiesForRole(ctx, "moderator"),
      });
      expect(res.statusCode).toBe(404);
    });

    it("shows a board's columns to a moderator once they're a member — only admin bypasses membership", async () => {
      const moderatorCookies = await cookiesForRole(ctx, "moderator");
      const [moderator] = (await ctx.userRepository.list()).filter((user) => user.role === "moderator");
      await ctx.memberRepository.addMember(WORKSPACE_ID, moderator.id);

      const res = await app.inject({
        method: "GET",
        url: `/boards/${ctx.boardId}/columns`,
        cookies: moderatorCookies,
      });
      expect(res.statusCode).toBe(200);
    });
  });
});
