import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryBoardColumnRepository } from "../repositories/board-column-repository.js";
import { InMemoryBoardRepository } from "../repositories/board-repository.js";
import { InMemorySprintRepository } from "../repositories/sprint-repository.js";
import { sprintRoutes } from "./sprints.js";

const WORKSPACE_ID = "33333333-3333-3333-3333-333333333333";

async function buildApp() {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
  const sprintRepository = new InMemorySprintRepository();
  const boardRepository = new InMemoryBoardRepository();
  const boardColumnRepository = new InMemoryBoardColumnRepository();
  await sprintRoutes(app, { sprintRepository, boardRepository, boardColumnRepository });
  return { app, sprintRepository, boardRepository };
}

function authCookies(app: Awaited<ReturnType<typeof buildApp>>["app"]) {
  return { token: app.jwt.sign({ sub: "test-user" }) };
}

describe("sprint routes", () => {
  let ctx: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    ctx = await buildApp();
  });

  it("ensures and lists a workspace's sprints", async () => {
    const res = await ctx.app.inject({ method: "GET", url: `/workspaces/${WORKSPACE_ID}/sprints` });

    expect(res.statusCode).toBe(200);
    const sprints = res.json();
    expect(sprints.length).toBeGreaterThan(0);
    expect(sprints[0]).toMatchObject({ code: "2026Q1S1", status: "completed" });
  });

  it("is idempotent across repeated GETs", async () => {
    const first = await ctx.app.inject({ method: "GET", url: `/workspaces/${WORKSPACE_ID}/sprints` });
    const second = await ctx.app.inject({ method: "GET", url: `/workspaces/${WORKSPACE_ID}/sprints` });

    expect(second.json()).toEqual(first.json());
  });

  it("resolves a board's sprint", async () => {
    await ctx.app.inject({ method: "GET", url: `/workspaces/${WORKSPACE_ID}/sprints` });
    const sprints = await ctx.sprintRepository.listByWorkspace(WORKSPACE_ID);

    const res = await ctx.app.inject({ method: "GET", url: `/boards/${sprints[0].boardId}/sprint` });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual(sprints[0]);
  });

  it("returns 404 for a board with no sprint", async () => {
    const board = await ctx.boardRepository.create(WORKSPACE_ID, { name: "Main" });

    const res = await ctx.app.inject({ method: "GET", url: `/boards/${board.id}/sprint` });
    expect(res.statusCode).toBe(404);
  });

  async function seedCurrentSprint() {
    await ctx.app.inject({ method: "GET", url: `/workspaces/${WORKSPACE_ID}/sprints` });
    const sprints = await ctx.sprintRepository.listByWorkspace(WORKSPACE_ID);
    return sprints.find((s) => s.status === "planned")!;
  }

  it("starts a planned sprint", async () => {
    const sprint = await seedCurrentSprint();

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/sprints/${sprint.id}`,
      cookies: authCookies(ctx.app),
      payload: { status: "active" },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe("active");
  });

  it("finishes an active sprint", async () => {
    const sprint = await seedCurrentSprint();
    await ctx.app.inject({
      method: "PATCH",
      url: `/sprints/${sprint.id}`,
      cookies: authCookies(ctx.app),
      payload: { status: "active" },
    });

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/sprints/${sprint.id}`,
      cookies: authCookies(ctx.app),
      payload: { status: "completed" },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe("completed");
  });

  it("rejects finishing a sprint that isn't active", async () => {
    const sprint = await seedCurrentSprint();

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/sprints/${sprint.id}`,
      cookies: authCookies(ctx.app),
      payload: { status: "completed" },
    });

    expect(res.statusCode).toBe(409);
  });

  it("rejects starting a sprint that is already completed", async () => {
    await ctx.app.inject({ method: "GET", url: `/workspaces/${WORKSPACE_ID}/sprints` });
    const sprints = await ctx.sprintRepository.listByWorkspace(WORKSPACE_ID);
    const completed = sprints.find((s) => s.status === "completed")!;

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/sprints/${completed.id}`,
      cookies: authCookies(ctx.app),
      payload: { status: "active" },
    });

    expect(res.statusCode).toBe(409);
  });

  it("rejects starting a second sprint while one is already active in the same workspace", async () => {
    const sprint = await seedCurrentSprint();
    const sprints = await ctx.sprintRepository.listByWorkspace(WORKSPACE_ID);
    const nextPlanned = sprints.find((s) => s.status === "planned" && s.id !== sprint.id)!;
    await ctx.app.inject({
      method: "PATCH",
      url: `/sprints/${sprint.id}`,
      cookies: authCookies(ctx.app),
      payload: { status: "active" },
    });

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/sprints/${nextPlanned.id}`,
      cookies: authCookies(ctx.app),
      payload: { status: "active" },
    });

    expect(res.statusCode).toBe(409);
  });

  it("allows two different workspaces to each have their own active sprint", async () => {
    const otherWorkspaceId = "44444444-4444-4444-4444-444444444444";
    const sprint = await seedCurrentSprint();
    await ctx.app.inject({ method: "GET", url: `/workspaces/${otherWorkspaceId}/sprints` });
    const otherSprints = await ctx.sprintRepository.listByWorkspace(otherWorkspaceId);
    const otherPlanned = otherSprints.find((s) => s.status === "planned")!;

    await ctx.app.inject({
      method: "PATCH",
      url: `/sprints/${sprint.id}`,
      cookies: authCookies(ctx.app),
      payload: { status: "active" },
    });
    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/sprints/${otherPlanned.id}`,
      cookies: authCookies(ctx.app),
      payload: { status: "active" },
    });

    expect(res.statusCode).toBe(200);
  });

  it("returns 404 when patching a missing sprint", async () => {
    const res = await ctx.app.inject({
      method: "PATCH",
      url: "/sprints/missing",
      cookies: authCookies(ctx.app),
      payload: { status: "active" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("rejects an invalid status value", async () => {
    const sprint = await seedCurrentSprint();

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/sprints/${sprint.id}`,
      cookies: authCookies(ctx.app),
      payload: { status: "planned" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 401 when patching a sprint without authentication", async () => {
    const sprint = await seedCurrentSprint();

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/sprints/${sprint.id}`,
      payload: { status: "active" },
    });
    expect(res.statusCode).toBe(401);
  });
});
