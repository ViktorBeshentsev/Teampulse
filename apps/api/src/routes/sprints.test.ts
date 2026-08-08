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
    expect(sprints[0]).toMatchObject({ code: "2026Q3S3", status: "planned" });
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
    // A brand-new workspace never has an already-completed sprint (that's
    // the point of the "start from the current sprint" fix) — mark one
    // completed directly to exercise this guard.
    const completed = await ctx.sprintRepository.updateStatus(sprints[0].id, "completed");

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/sprints/${completed!.id}`,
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

  describe("POST /workspaces/:workspaceId/sprints/quarters", () => {
    it("extends generation by one quarter when unit is 'quarter'", async () => {
      const before = await ctx.app.inject({ method: "GET", url: `/workspaces/${WORKSPACE_ID}/sprints` });
      const beforeSprints = before.json();

      const res = await ctx.app.inject({
        method: "POST",
        url: `/workspaces/${WORKSPACE_ID}/sprints/quarters`,
        cookies: authCookies(ctx.app),
        payload: { unit: "quarter" },
      });

      expect(res.statusCode).toBe(200);
      const afterSprints = res.json();
      expect(afterSprints.length).toBeGreaterThan(beforeSprints.length);
      expect(afterSprints[afterSprints.length - 1].quarterLabel).toBe("2026Q4");
    });

    it("jumps to next year's Q1 when unit is 'year'", async () => {
      // The read-time baseline only reaches the current quarter now — bring
      // it to this year's Q4 first via "+ Add quarter" before "+ Add year"
      // is actually usable.
      const before = await ctx.app.inject({
        method: "POST",
        url: `/workspaces/${WORKSPACE_ID}/sprints/quarters`,
        cookies: authCookies(ctx.app),
        payload: { unit: "quarter" },
      });
      const beforeSprints = before.json();

      const res = await ctx.app.inject({
        method: "POST",
        url: `/workspaces/${WORKSPACE_ID}/sprints/quarters`,
        cookies: authCookies(ctx.app),
        payload: { unit: "year" },
      });

      expect(res.statusCode).toBe(200);
      const afterSprints = res.json();
      expect(afterSprints.length).toBeGreaterThan(beforeSprints.length);
      expect(afterSprints[afterSprints.length - 1].quarterLabel).toBe("2027Q1");
    });

    it("works for a workspace with no sprints yet", async () => {
      const otherWorkspaceId = "55555555-5555-5555-5555-555555555555";

      const res = await ctx.app.inject({
        method: "POST",
        url: `/workspaces/${otherWorkspaceId}/sprints/quarters`,
        cookies: authCookies(ctx.app),
        payload: { unit: "quarter" },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().length).toBeGreaterThan(0);
    });

    it("rejects an invalid unit", async () => {
      const res = await ctx.app.inject({
        method: "POST",
        url: `/workspaces/${WORKSPACE_ID}/sprints/quarters`,
        cookies: authCookies(ctx.app),
        payload: { unit: "month" },
      });
      expect(res.statusCode).toBe(400);
    });

    it("rejects a second 'year' call in a row with 409 — the new latest quarter isn't a Q4 yet", async () => {
      const freshWorkspaceId = "66666666-6666-6666-6666-666666666666";
      // A brand-new workspace's baseline only reaches its current quarter —
      // bring it to this year's Q4 first via "+ Add quarter" before "+ Add
      // year" is actually usable.
      await ctx.app.inject({
        method: "POST",
        url: `/workspaces/${freshWorkspaceId}/sprints/quarters`,
        cookies: authCookies(ctx.app),
        payload: { unit: "quarter" },
      });
      const first = await ctx.app.inject({
        method: "POST",
        url: `/workspaces/${freshWorkspaceId}/sprints/quarters`,
        cookies: authCookies(ctx.app),
        payload: { unit: "year" },
      });
      expect(first.statusCode).toBe(200);

      const second = await ctx.app.inject({
        method: "POST",
        url: `/workspaces/${freshWorkspaceId}/sprints/quarters`,
        cookies: authCookies(ctx.app),
        payload: { unit: "year" },
      });
      expect(second.statusCode).toBe(409);
    });

    it("returns 401 without authentication", async () => {
      const res = await ctx.app.inject({
        method: "POST",
        url: `/workspaces/${WORKSPACE_ID}/sprints/quarters`,
        payload: { unit: "quarter" },
      });
      expect(res.statusCode).toBe(401);
    });
  });
});
