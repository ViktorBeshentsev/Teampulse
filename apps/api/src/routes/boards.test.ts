import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import type { UserRole } from "@teampulse/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryBoardColumnRepository } from "../repositories/board-column-repository.js";
import { InMemoryBoardRepository } from "../repositories/board-repository.js";
import { InMemoryUserRepository } from "../repositories/user-repository.js";
import { InMemoryWorkspaceMemberRepository } from "../repositories/workspace-member-repository.js";
import { boardRoutes } from "./boards.js";

const WORKSPACE_ID = "55555555-5555-5555-5555-555555555555";

async function buildApp() {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
  const boardColumnRepository = new InMemoryBoardColumnRepository();
  const boardRepository = new InMemoryBoardRepository();
  const userRepository = new InMemoryUserRepository();
  const memberRepository = new InMemoryWorkspaceMemberRepository();
  await boardRoutes(app, boardRepository, boardColumnRepository, userRepository, memberRepository);
  return { app, boardColumnRepository, boardRepository, userRepository, memberRepository };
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

describe("board routes", () => {
  let ctx: Awaited<ReturnType<typeof buildApp>>;
  let app: Awaited<ReturnType<typeof buildApp>>["app"];
  let boardColumnRepository: Awaited<ReturnType<typeof buildApp>>["boardColumnRepository"];
  let boardRepository: Awaited<ReturnType<typeof buildApp>>["boardRepository"];

  beforeEach(async () => {
    ctx = await buildApp();
    ({ app, boardColumnRepository, boardRepository } = ctx);
  });

  it("creates and lists boards for a workspace", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: await authCookies(ctx),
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

    const listRes = await app.inject({
      method: "GET",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: await authCookies(ctx),
    });
    expect(listRes.json()).toEqual([created]);
  });

  it("seeds a single implicit column for a backlog board", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: await authCookies(ctx),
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
      cookies: await authCookies(ctx),
      payload: { name: "", type: "backlog" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("rejects a missing type", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: await authCookies(ctx),
      payload: { name: "Backlog" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("rejects an invalid type", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: await authCookies(ctx),
      payload: { name: "Backlog", type: "scrum" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("rejects type 'kanban' — a general-purpose Kanban board is never user-creatable", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: await authCookies(ctx),
      payload: { name: "Main", type: "kanban" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("rejects type 'sprint' — only the internal sprint-provisioning service creates those", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: await authCookies(ctx),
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

  it("allows a moderator who is a member to create a board", async () => {
    const moderatorCookies = await cookiesForRole(ctx, "moderator");
    const [moderator] = (await ctx.userRepository.list()).filter((user) => user.role === "moderator");
    await ctx.memberRepository.addMember(WORKSPACE_ID, moderator.id);

    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: moderatorCookies,
      payload: { name: "Backlog", type: "backlog" },
    });
    expect(res.statusCode).toBe(201);
  });

  it("returns 404 when a moderator who isn't a member tries to create a board", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: await cookiesForRole(ctx, "moderator"),
      payload: { name: "Backlog", type: "backlog" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 403 when a regular user tries to create a board", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: await cookiesForRole(ctx, "regular"),
      payload: { name: "Backlog", type: "backlog" },
    });
    expect(res.statusCode).toBe(403);
  });

  it("returns 404 for a missing board", async () => {
    const res = await app.inject({ method: "GET", url: "/boards/missing", cookies: await authCookies(ctx) });
    expect(res.statusCode).toBe(404);
  });

  it("returns 401 for GET /boards/:id without authentication", async () => {
    const res = await app.inject({ method: "GET", url: "/boards/missing" });
    expect(res.statusCode).toBe(401);
  });

  it("returns 401 for GET /workspaces/:workspaceId/boards without authentication", async () => {
    const res = await app.inject({ method: "GET", url: `/workspaces/${WORKSPACE_ID}/boards` });
    expect(res.statusCode).toBe(401);
  });

  it("renames and repositions a board", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: await authCookies(ctx),
      payload: { name: "Backlog", type: "backlog" },
    });
    const { id } = createRes.json();

    const patchRes = await app.inject({
      method: "PATCH",
      url: `/boards/${id}`,
      cookies: await authCookies(ctx),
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
      cookies: await authCookies(ctx),
      payload: { name: "Renamed" },
    });
    expect(res.statusCode).toBe(409);
  });

  it("returns 404 when renaming a missing board", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: "/boards/missing",
      cookies: await authCookies(ctx),
      payload: { name: "Renamed" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 403 when a regular user tries to rename a board", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: await authCookies(ctx),
      payload: { name: "Backlog", type: "backlog" },
    });
    const { id } = createRes.json();

    const res = await app.inject({
      method: "PATCH",
      url: `/boards/${id}`,
      cookies: await cookiesForRole(ctx, "regular"),
      payload: { name: "Renamed" },
    });
    expect(res.statusCode).toBe(403);
  });

  it("returns 401 when renaming a board without authentication", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: await authCookies(ctx),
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
      cookies: await authCookies(ctx),
      payload: { name: "Backlog", type: "backlog" },
    });
    const { id } = createRes.json();

    const deleteRes = await app.inject({ method: "DELETE", url: `/boards/${id}`, cookies: await authCookies(ctx) });
    expect(deleteRes.statusCode).toBe(204);

    const getRes = await app.inject({ method: "GET", url: `/boards/${id}`, cookies: await authCookies(ctx) });
    expect(getRes.statusCode).toBe(404);
  });

  it("rejects deleting a sprint board", async () => {
    const sprintBoard = await boardRepository.create(WORKSPACE_ID, { name: "2026Q1S1", type: "sprint" });

    const res = await app.inject({ method: "DELETE", url: `/boards/${sprintBoard.id}`, cookies: await authCookies(ctx) });
    expect(res.statusCode).toBe(409);
  });

  it("returns 404 when deleting a missing board", async () => {
    const res = await app.inject({ method: "DELETE", url: "/boards/missing", cookies: await authCookies(ctx) });
    expect(res.statusCode).toBe(404);
  });

  it("returns 403 when a regular user tries to delete a board", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: await authCookies(ctx),
      payload: { name: "Backlog", type: "backlog" },
    });
    const { id } = createRes.json();

    const res = await app.inject({
      method: "DELETE",
      url: `/boards/${id}`,
      cookies: await cookiesForRole(ctx, "regular"),
    });
    expect(res.statusCode).toBe(403);
  });

  it("returns 401 when deleting a board without authentication", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: `/workspaces/${WORKSPACE_ID}/boards`,
      cookies: await authCookies(ctx),
      payload: { name: "Backlog", type: "backlog" },
    });
    const { id } = createRes.json();

    const res = await app.inject({ method: "DELETE", url: `/boards/${id}` });
    expect(res.statusCode).toBe(401);
  });

  describe("membership-based access control", () => {
    it("hides a board and its workspace's board list from a regular user who isn't a member", async () => {
      const createRes = await app.inject({
        method: "POST",
        url: `/workspaces/${WORKSPACE_ID}/boards`,
        cookies: await authCookies(ctx),
        payload: { name: "Backlog", type: "backlog" },
      });
      const { id } = createRes.json();
      const regularCookies = await cookiesForRole(ctx, "regular");

      const getRes = await app.inject({ method: "GET", url: `/boards/${id}`, cookies: regularCookies });
      expect(getRes.statusCode).toBe(404);

      const listRes = await app.inject({
        method: "GET",
        url: `/workspaces/${WORKSPACE_ID}/boards`,
        cookies: regularCookies,
      });
      expect(listRes.statusCode).toBe(404);
    });

    it("shows a board to a regular user once they're a member of its workspace", async () => {
      const createRes = await app.inject({
        method: "POST",
        url: `/workspaces/${WORKSPACE_ID}/boards`,
        cookies: await authCookies(ctx),
        payload: { name: "Backlog", type: "backlog" },
      });
      const { id } = createRes.json();
      const regularCookies = await cookiesForRole(ctx, "regular");
      const [regularUser] = (await ctx.userRepository.list()).filter((user) => user.role === "regular");
      await ctx.memberRepository.addMember(WORKSPACE_ID, regularUser.id);

      const getRes = await app.inject({ method: "GET", url: `/boards/${id}`, cookies: regularCookies });
      expect(getRes.statusCode).toBe(200);

      const listRes = await app.inject({
        method: "GET",
        url: `/workspaces/${WORKSPACE_ID}/boards`,
        cookies: regularCookies,
      });
      expect(listRes.statusCode).toBe(200);
    });

    it("hides a board from a moderator who isn't a member", async () => {
      const createRes = await app.inject({
        method: "POST",
        url: `/workspaces/${WORKSPACE_ID}/boards`,
        cookies: await authCookies(ctx),
        payload: { name: "Backlog", type: "backlog" },
      });
      const { id } = createRes.json();

      const getRes = await app.inject({
        method: "GET",
        url: `/boards/${id}`,
        cookies: await cookiesForRole(ctx, "moderator"),
      });
      expect(getRes.statusCode).toBe(404);
    });

    it("shows a board to a moderator once they're a member — only admin bypasses membership", async () => {
      const createRes = await app.inject({
        method: "POST",
        url: `/workspaces/${WORKSPACE_ID}/boards`,
        cookies: await authCookies(ctx),
        payload: { name: "Backlog", type: "backlog" },
      });
      const { id } = createRes.json();
      const moderatorCookies = await cookiesForRole(ctx, "moderator");
      const [moderator] = (await ctx.userRepository.list()).filter((user) => user.role === "moderator");
      await ctx.memberRepository.addMember(WORKSPACE_ID, moderator.id);

      const getRes = await app.inject({ method: "GET", url: `/boards/${id}`, cookies: moderatorCookies });
      expect(getRes.statusCode).toBe(200);
    });
  });
});
