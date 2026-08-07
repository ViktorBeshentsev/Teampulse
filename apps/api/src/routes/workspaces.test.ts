import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryBoardColumnRepository } from "../repositories/board-column-repository.js";
import { InMemoryBoardRepository } from "../repositories/board-repository.js";
import { InMemorySprintRepository } from "../repositories/sprint-repository.js";
import { InMemoryTaskRepository } from "../repositories/task-repository.js";
import type { TaskRepository } from "../repositories/task-repository.js";
import { InMemoryWorkspaceRepository } from "../repositories/workspace-repository.js";
import type { WorkspaceRepository } from "../repositories/workspace-repository.js";
import { workspaceRoutes } from "./workspaces.js";

async function buildApp(taskRepository: TaskRepository = new InMemoryTaskRepository()) {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
  const workspaceRepository: WorkspaceRepository = new InMemoryWorkspaceRepository();
  const boardRepository = new InMemoryBoardRepository();
  const boardColumnRepository = new InMemoryBoardColumnRepository();
  const sprintRepository = new InMemorySprintRepository();
  await workspaceRoutes(
    app,
    workspaceRepository,
    taskRepository,
    boardRepository,
    boardColumnRepository,
    sprintRepository,
  );
  return { app, boardRepository, boardColumnRepository, sprintRepository };
}

function authCookies(app: Awaited<ReturnType<typeof buildApp>>["app"]) {
  return { token: app.jwt.sign({ sub: "test-user" }) };
}

describe("workspace routes", () => {
  let ctx: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    ctx = await buildApp();
  });

  it("creates and lists a workspace", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: authCookies(ctx.app),
      payload: { name: "TeamPulse", key: "TP" },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json();
    expect(created).toMatchObject({ name: "TeamPulse", key: "TP" });

    const listRes = await ctx.app.inject({ method: "GET", url: "/workspaces" });
    expect(listRes.json()).toEqual([created]);
  });

  it("creates a default Main board with four columns alongside the workspace", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: authCookies(ctx.app),
      payload: { name: "TeamPulse", key: "TP" },
    });
    const workspace = createRes.json();

    const boards = await ctx.boardRepository.listByWorkspace(workspace.id);
    const main = boards.find((b) => b.name === "Main")!;
    expect(main.type).toBe("kanban");

    const columns = await ctx.boardColumnRepository.listByBoard(main.id);
    expect(columns.map((c) => c.label)).toEqual(["Todo", "In Progress", "Review", "Done"]);
  });

  it("also creates a Backlog board alongside the workspace", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: authCookies(ctx.app),
      payload: { name: "TeamPulse", key: "TP" },
    });
    const workspace = createRes.json();

    const boards = await ctx.boardRepository.listByWorkspace(workspace.id);
    const backlog = boards.find((b) => b.name === "Backlog")!;
    expect(backlog).toBeDefined();
    expect(backlog.type).toBe("backlog");

    const columns = await ctx.boardColumnRepository.listByBoard(backlog.id);
    expect(columns.map((c) => c.label)).toEqual(["Backlog"]);
  });

  it("auto-provisions only the current quarter's sprints alongside the workspace — not next quarter, and not the full history back to the epoch", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: authCookies(ctx.app),
      payload: { name: "TeamPulse", key: "TP" },
    });
    const workspace = createRes.json();

    const sprints = await ctx.sprintRepository.listByWorkspace(workspace.id);
    expect(sprints.length).toBeGreaterThan(0);
    expect(sprints[0].quarterLabel).not.toBe("2026Q1");
    const quarterLabels = new Set(sprints.map((s) => s.quarterLabel));
    expect(quarterLabels.size).toBe(1);
  });

  it("rejects an invalid key format", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: authCookies(ctx.app),
      payload: { name: "TeamPulse", key: "tp" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 409 for a duplicate key", async () => {
    await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: authCookies(ctx.app),
      payload: { name: "TeamPulse", key: "TP" },
    });

    const res = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: authCookies(ctx.app),
      payload: { name: "Other", key: "TP" },
    });
    expect(res.statusCode).toBe(409);
  });

  it("returns 401 when creating a workspace without authentication", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      payload: { name: "TeamPulse", key: "TP" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("returns 404 for a missing workspace", async () => {
    const res = await ctx.app.inject({ method: "GET", url: "/workspaces/missing" });
    expect(res.statusCode).toBe(404);
  });

  it("renames a workspace", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: authCookies(ctx.app),
      payload: { name: "TeamPulse", key: "TP" },
    });
    const { id } = createRes.json();

    const patchRes = await ctx.app.inject({
      method: "PATCH",
      url: `/workspaces/${id}`,
      cookies: authCookies(ctx.app),
      payload: { name: "Renamed" },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().name).toBe("Renamed");
  });

  it("returns 404 when renaming a missing workspace", async () => {
    const res = await ctx.app.inject({
      method: "PATCH",
      url: "/workspaces/missing",
      cookies: authCookies(ctx.app),
      payload: { name: "Renamed" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("blocks changing the key once the workspace has a ticket", async () => {
    const taskRepository = new InMemoryTaskRepository();
    const withTasks = await buildApp(taskRepository);
    const createRes = await withTasks.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: authCookies(withTasks.app),
      payload: { name: "TeamPulse", key: "TP" },
    });
    const workspace = createRes.json();
    await taskRepository.create({
      title: "Existing ticket",
      columnId: "33333333-3333-3333-3333-333333333333",
      workspaceId: workspace.id,
      key: "TP-1",
    });

    const res = await withTasks.app.inject({
      method: "PATCH",
      url: `/workspaces/${workspace.id}`,
      cookies: authCookies(withTasks.app),
      payload: { key: "NEW" },
    });
    expect(res.statusCode).toBe(409);
  });

  it("allows renaming (not changing the key) even with existing tickets", async () => {
    const taskRepository = new InMemoryTaskRepository();
    const withTasks = await buildApp(taskRepository);
    const createRes = await withTasks.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: authCookies(withTasks.app),
      payload: { name: "TeamPulse", key: "TP" },
    });
    const workspace = createRes.json();
    await taskRepository.create({
      title: "Existing ticket",
      columnId: "33333333-3333-3333-3333-333333333333",
      workspaceId: workspace.id,
      key: "TP-1",
    });

    const res = await withTasks.app.inject({
      method: "PATCH",
      url: `/workspaces/${workspace.id}`,
      cookies: authCookies(withTasks.app),
      payload: { name: "Renamed" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().name).toBe("Renamed");
  });

  it("returns 401 when renaming a workspace without authentication", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: authCookies(ctx.app),
      payload: { name: "TeamPulse", key: "TP" },
    });
    const { id } = createRes.json();

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/workspaces/${id}`,
      payload: { name: "Renamed" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("deletes a workspace", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: authCookies(ctx.app),
      payload: { name: "TeamPulse", key: "TP" },
    });
    const { id } = createRes.json();

    const deleteRes = await ctx.app.inject({
      method: "DELETE",
      url: `/workspaces/${id}`,
      cookies: authCookies(ctx.app),
    });
    expect(deleteRes.statusCode).toBe(204);

    const getRes = await ctx.app.inject({ method: "GET", url: `/workspaces/${id}` });
    expect(getRes.statusCode).toBe(404);
  });

  it("returns 404 when deleting a missing workspace", async () => {
    const res = await ctx.app.inject({
      method: "DELETE",
      url: "/workspaces/missing",
      cookies: authCookies(ctx.app),
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 401 when deleting a workspace without authentication", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: authCookies(ctx.app),
      payload: { name: "TeamPulse", key: "TP" },
    });
    const { id } = createRes.json();

    const res = await ctx.app.inject({ method: "DELETE", url: `/workspaces/${id}` });
    expect(res.statusCode).toBe(401);
  });
});
