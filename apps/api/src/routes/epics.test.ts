import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import type { UserRole } from "@teampulse/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryTaskRepository } from "../repositories/task-repository.js";
import { InMemoryUserRepository } from "../repositories/user-repository.js";
import { InMemoryWorkspaceMemberRepository } from "../repositories/workspace-member-repository.js";
import { InMemoryWorkspaceRepository } from "../repositories/workspace-repository.js";
import { epicRoutes } from "./epics.js";

async function buildApp() {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
  const taskRepository = new InMemoryTaskRepository();
  const workspaceRepository = new InMemoryWorkspaceRepository();
  const userRepository = new InMemoryUserRepository();
  const memberRepository = new InMemoryWorkspaceMemberRepository();
  await epicRoutes(app, taskRepository, workspaceRepository, userRepository, memberRepository);
  return { app, taskRepository, workspaceRepository, userRepository, memberRepository };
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

describe("epic routes", () => {
  let ctx: Awaited<ReturnType<typeof buildApp>>;
  let app: Awaited<ReturnType<typeof buildApp>>["app"];
  let taskRepository: Awaited<ReturnType<typeof buildApp>>["taskRepository"];
  let workspaceRepository: Awaited<ReturnType<typeof buildApp>>["workspaceRepository"];
  let workspaceId: string;

  beforeEach(async () => {
    ctx = await buildApp();
    ({ app, taskRepository, workspaceRepository } = ctx);
    const workspace = await workspaceRepository.create({ name: "TeamPulse", key: "TP" });
    workspaceId = workspace.id;
  });

  it("creates an epic with a distinct 'E'-prefixed key, no columnId, and no story points", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${workspaceId}/epics`,
      cookies: await authCookies(ctx),
      payload: { title: "Redesign onboarding", description: "A big multi-sprint effort" },
    });

    expect(res.statusCode).toBe(201);
    const epic = res.json();
    expect(epic).toMatchObject({
      key: "TP-E1",
      title: "Redesign onboarding",
      description: "A big multi-sprint effort",
      isEpic: true,
    });
    expect(epic.columnId).toBeUndefined();
    expect(epic.storyPoints).toBeUndefined();
  });

  it("shares the ticket-number counter with regular tasks but keeps its own key format", async () => {
    const taskNumber = await workspaceRepository.reserveNextTicketNumber(workspaceId);
    expect(taskNumber).toEqual({ workspaceKey: "TP", number: 1 });

    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${workspaceId}/epics`,
      cookies: await authCookies(ctx),
      payload: { title: "Epic two" },
    });

    expect(res.json().key).toBe("TP-E2");
  });

  it("rejects an empty title", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${workspaceId}/epics`,
      cookies: await authCookies(ctx),
      payload: { title: "" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 400 for a nonexistent workspace", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/workspaces/00000000-0000-0000-0000-000000000000/epics",
      cookies: await authCookies(ctx),
      payload: { title: "Orphan epic" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 401 when creating an epic without authentication", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${workspaceId}/epics`,
      payload: { title: "Epic" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("allows a moderator who is a member to create an epic", async () => {
    const moderatorCookies = await cookiesForRole(ctx, "moderator");
    const [moderator] = (await ctx.userRepository.list()).filter((user) => user.role === "moderator");
    await ctx.memberRepository.addMember(workspaceId, moderator.id);

    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${workspaceId}/epics`,
      cookies: moderatorCookies,
      payload: { title: "Epic" },
    });
    expect(res.statusCode).toBe(201);
  });

  it("returns 404 when a moderator who isn't a member tries to create an epic", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${workspaceId}/epics`,
      cookies: await cookiesForRole(ctx, "moderator"),
      payload: { title: "Epic" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 403 when a regular user tries to create an epic", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${workspaceId}/epics`,
      cookies: await cookiesForRole(ctx, "regular"),
      payload: { title: "Epic" },
    });
    expect(res.statusCode).toBe(403);
  });

  it("lists only epics for the workspace, excluding regular tasks", async () => {
    await app.inject({
      method: "POST",
      url: `/workspaces/${workspaceId}/epics`,
      cookies: await authCookies(ctx),
      payload: { title: "Epic one" },
    });
    await taskRepository.create({
      title: "A regular task",
      columnId: "11111111-1111-1111-1111-111111111111",
      workspaceId,
      key: "TP-99",
    });

    const listRes = await app.inject({
      method: "GET",
      url: `/workspaces/${workspaceId}/epics`,
      cookies: await authCookies(ctx),
    });
    const epics = listRes.json();
    expect(epics).toHaveLength(1);
    expect(epics[0]).toMatchObject({ title: "Epic one", isEpic: true });
  });

  it("returns 401 for GET /workspaces/:workspaceId/epics without authentication", async () => {
    const res = await app.inject({ method: "GET", url: `/workspaces/${workspaceId}/epics` });
    expect(res.statusCode).toBe(401);
  });

  describe("membership-based access control", () => {
    it("hides a workspace's epics from a regular user who isn't a member", async () => {
      const res = await app.inject({
        method: "GET",
        url: `/workspaces/${workspaceId}/epics`,
        cookies: await cookiesForRole(ctx, "regular"),
      });
      expect(res.statusCode).toBe(404);
    });

    it("shows a workspace's epics to a regular user once they're a member", async () => {
      const regularCookies = await cookiesForRole(ctx, "regular");
      const [regularUser] = (await ctx.userRepository.list()).filter((user) => user.role === "regular");
      await ctx.memberRepository.addMember(workspaceId, regularUser.id);

      const res = await app.inject({
        method: "GET",
        url: `/workspaces/${workspaceId}/epics`,
        cookies: regularCookies,
      });
      expect(res.statusCode).toBe(200);
    });

    it("hides a workspace's epics from a moderator who isn't a member", async () => {
      const res = await app.inject({
        method: "GET",
        url: `/workspaces/${workspaceId}/epics`,
        cookies: await cookiesForRole(ctx, "moderator"),
      });
      expect(res.statusCode).toBe(404);
    });

    it("shows a workspace's epics to a moderator once they're a member — only admin bypasses membership", async () => {
      const moderatorCookies = await cookiesForRole(ctx, "moderator");
      const [moderator] = (await ctx.userRepository.list()).filter((user) => user.role === "moderator");
      await ctx.memberRepository.addMember(workspaceId, moderator.id);

      const res = await app.inject({
        method: "GET",
        url: `/workspaces/${workspaceId}/epics`,
        cookies: moderatorCookies,
      });
      expect(res.statusCode).toBe(200);
    });
  });
});
