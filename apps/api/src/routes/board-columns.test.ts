import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryBoardColumnRepository } from "../repositories/board-column-repository.js";
import { InMemoryTaskRepository } from "../repositories/task-repository.js";
import type { TaskRepository } from "../repositories/task-repository.js";
import { boardColumnRoutes } from "./board-columns.js";

const BOARD_ID = "77777777-7777-7777-7777-777777777777";
const WORKSPACE_ID = "55555555-5555-5555-5555-555555555555";

async function buildApp(taskRepository: TaskRepository = new InMemoryTaskRepository()) {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
  await boardColumnRoutes(app, new InMemoryBoardColumnRepository(), taskRepository);
  return app;
}

function authCookies(app: Awaited<ReturnType<typeof buildApp>>) {
  return { token: app.jwt.sign({ sub: "test-user" }) };
}

describe("board column routes", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    app = await buildApp();
  });

  it("creates and lists columns for a board", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/boards/${BOARD_ID}/columns`,
      cookies: authCookies(app),
      payload: { label: "Todo" },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json();
    expect(created).toMatchObject({ label: "Todo", boardId: BOARD_ID, position: 0 });

    const listRes = await app.inject({ method: "GET", url: `/boards/${BOARD_ID}/columns` });
    expect(listRes.json()).toEqual([created]);
  });

  it("rejects an empty label", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/boards/${BOARD_ID}/columns`,
      cookies: authCookies(app),
      payload: { label: "" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 401 when creating a column without authentication", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/boards/${BOARD_ID}/columns`,
      payload: { label: "Todo" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("renames and repositions a column", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/boards/${BOARD_ID}/columns`,
      cookies: authCookies(app),
      payload: { label: "Todo" },
    });
    const { id } = createRes.json();

    const patchRes = await app.inject({
      method: "PATCH",
      url: `/board-columns/${id}`,
      cookies: authCookies(app),
      payload: { label: "Renamed", position: 2 },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json()).toMatchObject({ label: "Renamed", position: 2 });
  });

  it("returns 404 when renaming a missing column", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: "/board-columns/missing",
      cookies: authCookies(app),
      payload: { label: "Renamed" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 401 when renaming a column without authentication", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/boards/${BOARD_ID}/columns`,
      cookies: authCookies(app),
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
      url: `/boards/${BOARD_ID}/columns`,
      cookies: authCookies(app),
      payload: { label: "Todo" },
    });
    const { id } = createRes.json();

    const deleteRes = await app.inject({
      method: "DELETE",
      url: `/board-columns/${id}`,
      cookies: authCookies(app),
    });
    expect(deleteRes.statusCode).toBe(204);
  });

  it("blocks deleting a column that still has tasks", async () => {
    const taskRepository = new InMemoryTaskRepository();
    const withTasks = await buildApp(taskRepository);
    const createRes = await withTasks.inject({
      method: "POST",
      url: `/boards/${BOARD_ID}/columns`,
      cookies: authCookies(withTasks),
      payload: { label: "Todo" },
    });
    const column = createRes.json();
    await taskRepository.create({
      title: "In progress ticket",
      columnId: column.id,
      workspaceId: WORKSPACE_ID,
      key: "TP-1",
    });

    const res = await withTasks.inject({
      method: "DELETE",
      url: `/board-columns/${column.id}`,
      cookies: authCookies(withTasks),
    });
    expect(res.statusCode).toBe(409);
  });

  it("returns 404 when deleting a missing column", async () => {
    const res = await app.inject({
      method: "DELETE",
      url: "/board-columns/missing",
      cookies: authCookies(app),
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 401 when deleting a column without authentication", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/boards/${BOARD_ID}/columns`,
      cookies: authCookies(app),
      payload: { label: "Todo" },
    });
    const { id } = createRes.json();

    const res = await app.inject({ method: "DELETE", url: `/board-columns/${id}` });
    expect(res.statusCode).toBe(401);
  });
});
