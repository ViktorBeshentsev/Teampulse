import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryBoardColumnRepository } from "../repositories/board-column-repository.js";
import { InMemoryBoardRepository } from "../repositories/board-repository.js";
import { boardRoutes } from "./boards.js";

const WORKSPACE_ID = "55555555-5555-5555-5555-555555555555";

async function buildApp() {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
  const boardColumnRepository = new InMemoryBoardColumnRepository();
  const boardRepository = new InMemoryBoardRepository();
  await boardRoutes(app, boardRepository, boardColumnRepository);
  return { app, boardColumnRepository, boardRepository };
}

function authCookies(app: Awaited<ReturnType<typeof buildApp>>["app"]) {
  return { token: app.jwt.sign({ sub: "test-user" }) };
}

describe("board routes", () => {
  let app: Awaited<ReturnType<typeof buildApp>>["app"];
  let boardColumnRepository: Awaited<ReturnType<typeof buildApp>>["boardColumnRepository"];
  let boardRepository: Awaited<ReturnType<typeof buildApp>>["boardRepository"];

  beforeEach(async () => {
    ({ app, boardColumnRepository, boardRepository } = await buildApp());
  });

  it("creates and lists boards for a workspace", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: authCookies(app),
      payload: { name: "Backlog", type: "backlog" },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json();
    expect(created).toMatchObject({
      name: "Backlog",
      workspaceId: WORKSPACE_ID,
      type: "backlog",
      position: 0,
    });

    const listRes = await app.inject({ method: "GET", url: `/workspaces/${WORKSPACE_ID}/boards` });
    expect(listRes.json()).toEqual([created]);
  });

  it("seeds a single implicit column for a backlog board", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: authCookies(app),
      payload: { name: "Backlog", type: "backlog" },
    });
    const created = createRes.json();
    expect(created.type).toBe("backlog");

    const columns = await boardColumnRepository.listByBoard(created.id);
    expect(columns.map((c) => c.label)).toEqual(["Backlog"]);
  });

  it("rejects an empty name", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: authCookies(app),
      payload: { name: "", type: "backlog" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("rejects a missing type", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: authCookies(app),
      payload: { name: "Backlog" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("rejects an invalid type", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: authCookies(app),
      payload: { name: "Backlog", type: "scrum" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("rejects type 'kanban' — a general-purpose Kanban board is never user-creatable", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: authCookies(app),
      payload: { name: "Main", type: "kanban" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("rejects type 'sprint' — only the internal sprint-provisioning service creates those", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: authCookies(app),
      payload: { name: "2026Q1S1", type: "sprint" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 401 when creating a board without authentication", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      payload: { name: "Backlog", type: "backlog" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("returns 404 for a missing board", async () => {
    const res = await app.inject({ method: "GET", url: "/boards/missing" });
    expect(res.statusCode).toBe(404);
  });

  it("renames and repositions a board", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: authCookies(app),
      payload: { name: "Backlog", type: "backlog" },
    });
    const { id } = createRes.json();

    const patchRes = await app.inject({
      method: "PATCH",
      url: `/boards/${id}`,
      cookies: authCookies(app),
      payload: { name: "Renamed", position: 2 },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json()).toMatchObject({ name: "Renamed", position: 2 });
  });

  it("rejects renaming/repositioning a sprint board — its name is its sprint code", async () => {
    const sprintBoard = await boardRepository.create(WORKSPACE_ID, { name: "2026Q1S1", type: "sprint" });

    const res = await app.inject({
      method: "PATCH",
      url: `/boards/${sprintBoard.id}`,
      cookies: authCookies(app),
      payload: { name: "Renamed" },
    });
    expect(res.statusCode).toBe(409);
  });

  it("returns 404 when renaming a missing board", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: "/boards/missing",
      cookies: authCookies(app),
      payload: { name: "Renamed" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 401 when renaming a board without authentication", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: authCookies(app),
      payload: { name: "Backlog", type: "backlog" },
    });
    const { id } = createRes.json();

    const res = await app.inject({ method: "PATCH", url: `/boards/${id}`, payload: { name: "Renamed" } });
    expect(res.statusCode).toBe(401);
  });

  it("deletes a board", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: authCookies(app),
      payload: { name: "Backlog", type: "backlog" },
    });
    const { id } = createRes.json();

    const deleteRes = await app.inject({ method: "DELETE", url: `/boards/${id}`, cookies: authCookies(app) });
    expect(deleteRes.statusCode).toBe(204);

    const getRes = await app.inject({ method: "GET", url: `/boards/${id}` });
    expect(getRes.statusCode).toBe(404);
  });

  it("rejects deleting a sprint board", async () => {
    const sprintBoard = await boardRepository.create(WORKSPACE_ID, { name: "2026Q1S1", type: "sprint" });

    const res = await app.inject({ method: "DELETE", url: `/boards/${sprintBoard.id}`, cookies: authCookies(app) });
    expect(res.statusCode).toBe(409);
  });

  it("returns 404 when deleting a missing board", async () => {
    const res = await app.inject({ method: "DELETE", url: "/boards/missing", cookies: authCookies(app) });
    expect(res.statusCode).toBe(404);
  });

  it("returns 401 when deleting a board without authentication", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: authCookies(app),
      payload: { name: "Backlog", type: "backlog" },
    });
    const { id } = createRes.json();

    const res = await app.inject({ method: "DELETE", url: `/boards/${id}` });
    expect(res.statusCode).toBe(401);
  });
});
