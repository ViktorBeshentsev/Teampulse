import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import type { UserRole } from "@teampulse/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryUserRepository } from "../repositories/user-repository.js";
import { InMemoryWorkspaceMemberRepository } from "../repositories/workspace-member-repository.js";
import { InMemoryWorkspaceRepository } from "../repositories/workspace-repository.js";
import { workspaceMemberRoutes } from "./workspace-members.js";

async function buildApp() {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
  const workspaceRepository = new InMemoryWorkspaceRepository();
  const userRepository = new InMemoryUserRepository();
  const memberRepository = new InMemoryWorkspaceMemberRepository();
  await workspaceMemberRoutes(app, workspaceRepository, userRepository, memberRepository);
  const workspaceA = await workspaceRepository.create({ name: "Alpha", key: "AL" });
  const workspaceB = await workspaceRepository.create({ name: "Beta", key: "BE" });
  return { app, workspaceRepository, userRepository, memberRepository, workspaceA, workspaceB };
}

async function adminCookies(ctx: Awaited<ReturnType<typeof buildApp>>) {
  const existingAdmin = (await ctx.userRepository.list()).find((user) => user.role === "admin");
  const admin =
    existingAdmin ??
    (await ctx.userRepository.create({ name: "Admin", email: "admin@example.com", passwordHash: "h" }));
  return { token: ctx.app.jwt.sign({ sub: admin.id }) };
}

async function cookiesForRole(ctx: Awaited<ReturnType<typeof buildApp>>, role: UserRole) {
  await adminCookies(ctx);
  const user = await ctx.userRepository.create({
    name: "Subject",
    email: `subject-${crypto.randomUUID()}@example.com`,
    passwordHash: "h",
  });
  await ctx.userRepository.setRole(user.id, role);
  return { cookies: { token: ctx.app.jwt.sign({ sub: user.id }) }, userId: user.id };
}

describe("workspace member routes", () => {
  let ctx: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    ctx = await buildApp();
  });

  describe("DELETE /workspaces/:workspaceId/members/:userId", () => {
    it("returns 401 without authentication", async () => {
      const res = await ctx.app.inject({
        method: "DELETE",
        url: `/workspaces/${ctx.workspaceA.id}/members/missing`,
      });
      expect(res.statusCode).toBe(401);
    });

    it("returns 403 for a regular caller", async () => {
      const { cookies } = await cookiesForRole(ctx, "regular");

      const res = await ctx.app.inject({
        method: "DELETE",
        url: `/workspaces/${ctx.workspaceA.id}/members/missing`,
        cookies,
      });

      expect(res.statusCode).toBe(403);
    });

    it("lets an admin revoke a member's access unconditionally", async () => {
      const { userId } = await cookiesForRole(ctx, "regular");
      await ctx.memberRepository.addMember(ctx.workspaceA.id, userId);

      const res = await ctx.app.inject({
        method: "DELETE",
        url: `/workspaces/${ctx.workspaceA.id}/members/${userId}`,
        cookies: await adminCookies(ctx),
      });

      expect(res.statusCode).toBe(204);
      expect(await ctx.memberRepository.isMember(ctx.workspaceA.id, userId)).toBe(false);
    });

    it("returns 403 when a moderator who isn't a member tries to revoke access", async () => {
      const { userId } = await cookiesForRole(ctx, "regular");
      await ctx.memberRepository.addMember(ctx.workspaceA.id, userId);
      const moderator = await cookiesForRole(ctx, "moderator");

      const res = await ctx.app.inject({
        method: "DELETE",
        url: `/workspaces/${ctx.workspaceA.id}/members/${userId}`,
        cookies: moderator.cookies,
      });

      expect(res.statusCode).toBe(403);
      expect(await ctx.memberRepository.isMember(ctx.workspaceA.id, userId)).toBe(true);
    });

    it("lets a moderator revoke access within a workspace they're themselves a member of", async () => {
      const { userId } = await cookiesForRole(ctx, "regular");
      await ctx.memberRepository.addMember(ctx.workspaceA.id, userId);
      const moderator = await cookiesForRole(ctx, "moderator");
      await ctx.memberRepository.addMember(ctx.workspaceA.id, moderator.userId);

      const res = await ctx.app.inject({
        method: "DELETE",
        url: `/workspaces/${ctx.workspaceA.id}/members/${userId}`,
        cookies: moderator.cookies,
      });

      expect(res.statusCode).toBe(204);
      expect(await ctx.memberRepository.isMember(ctx.workspaceA.id, userId)).toBe(false);
    });

    it("is idempotent — revoking a non-member also returns 204", async () => {
      const res = await ctx.app.inject({
        method: "DELETE",
        url: `/workspaces/${ctx.workspaceA.id}/members/00000000-0000-0000-0000-000000000000`,
        cookies: await adminCookies(ctx),
      });

      expect(res.statusCode).toBe(204);
    });
  });

  describe("GET /users/:id/workspaces", () => {
    it("returns 401 without authentication", async () => {
      const res = await ctx.app.inject({ method: "GET", url: "/users/missing/workspaces" });
      expect(res.statusCode).toBe(401);
    });

    it("returns 403 for a regular caller", async () => {
      const { cookies } = await cookiesForRole(ctx, "regular");

      const res = await ctx.app.inject({ method: "GET", url: "/users/missing/workspaces", cookies });

      expect(res.statusCode).toBe(403);
    });

    it("returns every workspace the target is a member of, for an admin caller", async () => {
      const { userId } = await cookiesForRole(ctx, "regular");
      await ctx.memberRepository.addMember(ctx.workspaceA.id, userId);
      await ctx.memberRepository.addMember(ctx.workspaceB.id, userId);

      const res = await ctx.app.inject({
        method: "GET",
        url: `/users/${userId}/workspaces`,
        cookies: await adminCookies(ctx),
      });

      expect(res.statusCode).toBe(200);
      const ids = res.json().map((workspace: { id: string }) => workspace.id);
      expect(ids.sort()).toEqual([ctx.workspaceA.id, ctx.workspaceB.id].sort());
    });

    it("only returns the intersection with the moderator caller's own accessible workspaces", async () => {
      const { userId } = await cookiesForRole(ctx, "regular");
      await ctx.memberRepository.addMember(ctx.workspaceA.id, userId);
      await ctx.memberRepository.addMember(ctx.workspaceB.id, userId);
      const moderator = await cookiesForRole(ctx, "moderator");
      await ctx.memberRepository.addMember(ctx.workspaceA.id, moderator.userId);

      const res = await ctx.app.inject({
        method: "GET",
        url: `/users/${userId}/workspaces`,
        cookies: moderator.cookies,
      });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toHaveLength(1);
      expect(res.json()[0].id).toBe(ctx.workspaceA.id);
    });

    it("returns an empty list when the moderator caller isn't a member of anything", async () => {
      const { userId } = await cookiesForRole(ctx, "regular");
      await ctx.memberRepository.addMember(ctx.workspaceA.id, userId);
      const moderator = await cookiesForRole(ctx, "moderator");

      const res = await ctx.app.inject({
        method: "GET",
        url: `/users/${userId}/workspaces`,
        cookies: moderator.cookies,
      });

      expect(res.json()).toEqual([]);
    });
  });
});
