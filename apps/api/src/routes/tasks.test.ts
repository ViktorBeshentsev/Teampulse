import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryBoardColumnRepository } from "../repositories/board-column-repository.js";
import { InMemoryBoardRepository } from "../repositories/board-repository.js";
import { InMemoryTaskRepository } from "../repositories/task-repository.js";
import type { TaskRepository } from "../repositories/task-repository.js";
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
  const taskRepository = taskRepositoryOverride ?? new InMemoryTaskRepository();

  const workspace = await workspaceRepository.create({ name: "TeamPulse", key: "TP" });
  const board = await boardRepository.create(workspace.id, { name: "Main" });
  const column = await boardColumnRepository.create(board.id, { label: "Todo" });
  const otherColumn = await boardColumnRepository.create(board.id, { label: "Done" });

  const deps: TaskRouteDependencies = { taskRepository, boardColumnRepository, boardRepository, workspaceRepository };
  await taskRoutes(app, deps);
  return { app, board, columnId: column.id, otherColumnId: otherColumn.id, taskRepository };
}

function authCookies(app: Awaited<ReturnType<typeof buildApp>>["app"]) {
  return { token: app.jwt.sign({ sub: "test-user" }) };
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
      cookies: authCookies(ctx.app),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json();
    expect(created.columnId).toBe(ctx.columnId);
    expect(created.key).toBe("TP-1");
    expect(created.priority).toBe("medium");

    const listRes = await ctx.app.inject({ method: "GET", url: "/tasks" });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json()).toEqual([created]);
  });

  it("rejects an empty title", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: authCookies(ctx.app),
      payload: { title: "", columnId: ctx.columnId },
    });
    expect(res.statusCode).toBe(400);
  });

  it("rejects a create payload missing columnId", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: authCookies(ctx.app),
      payload: { title: "Write docs" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("rejects a create payload with a nonexistent columnId", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: authCookies(ctx.app),
      payload: { title: "Write docs", columnId: "00000000-0000-0000-0000-000000000000" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 404 for a missing task", async () => {
    const res = await ctx.app.inject({ method: "GET", url: "/tasks/missing" });
    expect(res.statusCode).toBe(404);
  });

  it("updates and deletes a task", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: authCookies(ctx.app),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const { id } = createRes.json();

    const patchRes = await ctx.app.inject({
      method: "PATCH",
      url: `/tasks/${id}`,
      cookies: authCookies(ctx.app),
      payload: { columnId: ctx.otherColumnId },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().columnId).toBe(ctx.otherColumnId);

    const deleteRes = await ctx.app.inject({
      method: "DELETE",
      url: `/tasks/${id}`,
      cookies: authCookies(ctx.app),
    });
    expect(deleteRes.statusCode).toBe(204);

    const getRes = await ctx.app.inject({ method: "GET", url: `/tasks/${id}` });
    expect(getRes.statusCode).toBe(404);
  });

  it("returns the task for a valid id", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: authCookies(ctx.app),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const created = createRes.json();

    const getRes = await ctx.app.inject({ method: "GET", url: `/tasks/${created.id}` });

    expect(getRes.statusCode).toBe(200);
    expect(getRes.json()).toEqual(created);
  });

  it("returns the task for a valid key", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: authCookies(ctx.app),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const created = createRes.json();

    const getRes = await ctx.app.inject({ method: "GET", url: `/tasks/key/${created.key}` });

    expect(getRes.statusCode).toBe(200);
    expect(getRes.json()).toEqual(created);
  });

  it("returns 404 for a missing task key", async () => {
    const res = await ctx.app.inject({ method: "GET", url: "/tasks/key/NOPE-1" });
    expect(res.statusCode).toBe(404);
  });

  it("rejects an invalid priority filter", async () => {
    const res = await ctx.app.inject({ method: "GET", url: "/tasks?priority=bogus" });
    expect(res.statusCode).toBe(400);
  });

  it("filters by priority", async () => {
    await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: authCookies(ctx.app),
      payload: { title: "Low", columnId: ctx.columnId, priority: "low" },
    });
    const highRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: authCookies(ctx.app),
      payload: { title: "High", columnId: ctx.columnId, priority: "high" },
    });
    const high = highRes.json();

    const listRes = await ctx.app.inject({ method: "GET", url: "/tasks?priority=high" });
    expect(listRes.json()).toEqual([high]);
  });

  it("filters by boardId", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: authCookies(ctx.app),
      payload: { title: "In board", columnId: ctx.columnId },
    });
    const created = createRes.json();

    const listRes = await ctx.app.inject({ method: "GET", url: `/tasks?boardId=${ctx.board.id}` });
    expect(listRes.json()).toEqual([created]);

    const otherBoardRes = await ctx.app.inject({
      method: "GET",
      url: "/tasks?boardId=00000000-0000-0000-0000-000000000000",
    });
    expect(otherBoardRes.json()).toEqual([]);
  });

  it("returns 404 when updating a missing task", async () => {
    const res = await ctx.app.inject({
      method: "PATCH",
      url: "/tasks/missing",
      cookies: authCookies(ctx.app),
      payload: { columnId: ctx.otherColumnId },
    });
    expect(res.statusCode).toBe(404);
  });

  it("rejects an update payload with a nonexistent columnId", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: authCookies(ctx.app),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const { id } = createRes.json();

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/tasks/${id}`,
      cookies: authCookies(ctx.app),
      payload: { columnId: "00000000-0000-0000-0000-000000000000" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("rejects an invalid update payload", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/tasks",
      cookies: authCookies(ctx.app),
      payload: { title: "Write docs", columnId: ctx.columnId },
    });
    const { id } = createRes.json();

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/tasks/${id}`,
      cookies: authCookies(ctx.app),
      payload: {},
    });

    expect(res.statusCode).toBe(400);
  });

  it("returns 404 when deleting a missing task", async () => {
    const res = await ctx.app.inject({
      method: "DELETE",
      url: "/tasks/missing",
      cookies: authCookies(ctx.app),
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
      cookies: authCookies(ctx.app),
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
      cookies: authCookies(ctx.app),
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
      cookies: { token: failing.app.jwt.sign({ sub: "test-user" }) },
      payload: { title: "Write docs", columnId: failing.columnId },
    });

    expect(res.statusCode).toBe(500);
  });
});
