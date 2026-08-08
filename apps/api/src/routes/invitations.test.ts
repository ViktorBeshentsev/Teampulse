import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import type { UserRole } from "@teampulse/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryNotificationRepository } from "../repositories/notification-repository.js";
import { InMemoryUserRepository } from "../repositories/user-repository.js";
import { InMemoryWorkspaceInvitationRepository } from "../repositories/workspace-invitation-repository.js";
import { InMemoryWorkspaceMemberRepository } from "../repositories/workspace-member-repository.js";
import { InMemoryWorkspaceRepository } from "../repositories/workspace-repository.js";
import { invitationRoutes } from "./invitations.js";

async function buildApp() {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
  const invitationRepository = new InMemoryWorkspaceInvitationRepository();
  const workspaceRepository = new InMemoryWorkspaceRepository();
  const userRepository = new InMemoryUserRepository();
  const memberRepository = new InMemoryWorkspaceMemberRepository();
  const notificationRepository = new InMemoryNotificationRepository();
  await invitationRoutes(app, invitationRepository, workspaceRepository, userRepository, memberRepository, notificationRepository);
  const workspace = await workspaceRepository.create({ name: "TeamPulse", key: "TP" });
  return {
    app,
    invitationRepository,
    workspaceRepository,
    userRepository,
    memberRepository,
    notificationRepository,
    workspace,
  };
}

// The very first user InMemoryUserRepository ever creates becomes admin
// (see user-repository.ts) — used as the default authenticated caller for
// every test that doesn't specifically exercise role restrictions.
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

describe("invitation routes", () => {
  let ctx: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    ctx = await buildApp();
  });

  describe("POST /workspaces/:workspaceId/invitations", () => {
    it("creates an invitation and a linked notification", async () => {
      const { userId } = await cookiesForRole(ctx, "regular");

      const res = await ctx.app.inject({
        method: "POST",
        url: `/workspaces/${ctx.workspace.id}/invitations`,
        cookies: await adminCookies(ctx),
        payload: { userId },
      });

      expect(res.statusCode).toBe(201);
      const invitation = res.json();
      expect(invitation).toMatchObject({ workspaceId: ctx.workspace.id, invitedUserId: userId });

      const notifications = await ctx.notificationRepository.listUnreadForUser(userId);
      expect(notifications).toHaveLength(1);
      expect(notifications[0]).toMatchObject({ type: "workspace_invitation", invitationId: invitation.id });
    });

    it("allows a moderator who is a member to invite a user", async () => {
      const { userId } = await cookiesForRole(ctx, "regular");
      const moderator = await cookiesForRole(ctx, "moderator");
      await ctx.memberRepository.addMember(ctx.workspace.id, moderator.userId);

      const res = await ctx.app.inject({
        method: "POST",
        url: `/workspaces/${ctx.workspace.id}/invitations`,
        cookies: moderator.cookies,
        payload: { userId },
      });

      expect(res.statusCode).toBe(201);
    });

    it("returns 403 when a moderator who isn't a member tries to invite a user", async () => {
      const { userId } = await cookiesForRole(ctx, "regular");
      const moderatorCookies = await cookiesForRole(ctx, "moderator");

      const res = await ctx.app.inject({
        method: "POST",
        url: `/workspaces/${ctx.workspace.id}/invitations`,
        cookies: moderatorCookies.cookies,
        payload: { userId },
      });

      expect(res.statusCode).toBe(403);
    });

    it("returns 403 when a regular user tries to invite someone", async () => {
      const { userId } = await cookiesForRole(ctx, "regular");
      const regularCookies = await cookiesForRole(ctx, "regular");

      const res = await ctx.app.inject({
        method: "POST",
        url: `/workspaces/${ctx.workspace.id}/invitations`,
        cookies: regularCookies.cookies,
        payload: { userId },
      });

      expect(res.statusCode).toBe(403);
    });

    it("returns 401 without authentication", async () => {
      const { userId } = await cookiesForRole(ctx, "regular");

      const res = await ctx.app.inject({
        method: "POST",
        url: `/workspaces/${ctx.workspace.id}/invitations`,
        payload: { userId },
      });

      expect(res.statusCode).toBe(401);
    });

    it("returns 404 for a missing workspace", async () => {
      const { userId } = await cookiesForRole(ctx, "regular");

      const res = await ctx.app.inject({
        method: "POST",
        url: "/workspaces/missing/invitations",
        cookies: await adminCookies(ctx),
        payload: { userId },
      });

      expect(res.statusCode).toBe(404);
    });

    it("returns 404 for a missing user", async () => {
      const res = await ctx.app.inject({
        method: "POST",
        url: `/workspaces/${ctx.workspace.id}/invitations`,
        cookies: await adminCookies(ctx),
        payload: { userId: "00000000-0000-0000-0000-000000000000" },
      });

      expect(res.statusCode).toBe(404);
    });

    it("returns 409 when the user is already a member of the workspace", async () => {
      const { userId } = await cookiesForRole(ctx, "regular");
      await ctx.memberRepository.addMember(ctx.workspace.id, userId);

      const res = await ctx.app.inject({
        method: "POST",
        url: `/workspaces/${ctx.workspace.id}/invitations`,
        cookies: await adminCookies(ctx),
        payload: { userId },
      });

      expect(res.statusCode).toBe(409);
    });

    it("returns 409 when a live invitation for that pair already exists", async () => {
      const { userId } = await cookiesForRole(ctx, "regular");
      const admin = await adminCookies(ctx);
      await ctx.app.inject({
        method: "POST",
        url: `/workspaces/${ctx.workspace.id}/invitations`,
        cookies: admin,
        payload: { userId },
      });

      const res = await ctx.app.inject({
        method: "POST",
        url: `/workspaces/${ctx.workspace.id}/invitations`,
        cookies: admin,
        payload: { userId },
      });

      expect(res.statusCode).toBe(409);
    });

    it("rejects an invalid body", async () => {
      const res = await ctx.app.inject({
        method: "POST",
        url: `/workspaces/${ctx.workspace.id}/invitations`,
        cookies: await adminCookies(ctx),
        payload: { userId: "not-a-uuid" },
      });

      expect(res.statusCode).toBe(400);
    });
  });

  describe("POST /invitations/:id/accept", () => {
    async function createInvitation() {
      const { userId, cookies: invitedCookies } = await cookiesForRole(ctx, "regular");
      const createRes = await ctx.app.inject({
        method: "POST",
        url: `/workspaces/${ctx.workspace.id}/invitations`,
        cookies: await adminCookies(ctx),
        payload: { userId },
      });
      return { invitation: createRes.json(), userId, invitedCookies };
    }

    it("accepts the invitation, grants membership, and marks the notification read", async () => {
      const { invitation, userId, invitedCookies } = await createInvitation();

      const res = await ctx.app.inject({
        method: "POST",
        url: `/invitations/${invitation.id}/accept`,
        cookies: invitedCookies,
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().acceptedAt).toBeDefined();
      expect(await ctx.memberRepository.isMember(ctx.workspace.id, userId)).toBe(true);
      expect(await ctx.notificationRepository.listUnreadForUser(userId)).toHaveLength(0);
    });

    it("is idempotent — accepting an already-accepted invitation succeeds again", async () => {
      const { invitation, invitedCookies } = await createInvitation();
      await ctx.app.inject({ method: "POST", url: `/invitations/${invitation.id}/accept`, cookies: invitedCookies });

      const res = await ctx.app.inject({
        method: "POST",
        url: `/invitations/${invitation.id}/accept`,
        cookies: invitedCookies,
      });

      expect(res.statusCode).toBe(200);
    });

    it("returns 403 when someone other than the invited user tries to accept", async () => {
      const { invitation } = await createInvitation();
      const someoneElse = await cookiesForRole(ctx, "regular");

      const res = await ctx.app.inject({
        method: "POST",
        url: `/invitations/${invitation.id}/accept`,
        cookies: someoneElse.cookies,
      });

      expect(res.statusCode).toBe(403);
    });

    it("returns 404 for a missing invitation", async () => {
      const { invitedCookies } = await createInvitation();

      const res = await ctx.app.inject({
        method: "POST",
        url: "/invitations/missing/accept",
        cookies: invitedCookies,
      });

      expect(res.statusCode).toBe(404);
    });

    it("returns 401 without authentication", async () => {
      const { invitation } = await createInvitation();

      const res = await ctx.app.inject({ method: "POST", url: `/invitations/${invitation.id}/accept` });

      expect(res.statusCode).toBe(401);
    });
  });

  describe("POST /invitations/:id/defer", () => {
    async function createInvitation() {
      const { userId, cookies: invitedCookies } = await cookiesForRole(ctx, "regular");
      const createRes = await ctx.app.inject({
        method: "POST",
        url: `/workspaces/${ctx.workspace.id}/invitations`,
        cookies: await adminCookies(ctx),
        payload: { userId },
      });
      return { invitation: createRes.json(), userId, invitedCookies };
    }

    it("sets promptedAt without granting membership or touching the notification", async () => {
      const { invitation, userId, invitedCookies } = await createInvitation();

      const res = await ctx.app.inject({
        method: "POST",
        url: `/invitations/${invitation.id}/defer`,
        cookies: invitedCookies,
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().promptedAt).toBeDefined();
      expect(res.json().acceptedAt).toBeUndefined();
      expect(await ctx.memberRepository.isMember(ctx.workspace.id, userId)).toBe(false);
      expect(await ctx.notificationRepository.listUnreadForUser(userId)).toHaveLength(1);
    });

    it("returns 403 when someone other than the invited user tries to defer", async () => {
      const { invitation } = await createInvitation();
      const someoneElse = await cookiesForRole(ctx, "regular");

      const res = await ctx.app.inject({
        method: "POST",
        url: `/invitations/${invitation.id}/defer`,
        cookies: someoneElse.cookies,
      });

      expect(res.statusCode).toBe(403);
    });

    it("returns 404 for a missing invitation", async () => {
      const { invitedCookies } = await createInvitation();

      const res = await ctx.app.inject({
        method: "POST",
        url: "/invitations/missing/defer",
        cookies: invitedCookies,
      });

      expect(res.statusCode).toBe(404);
    });

    it("returns 401 without authentication", async () => {
      const { invitation } = await createInvitation();

      const res = await ctx.app.inject({ method: "POST", url: `/invitations/${invitation.id}/defer` });

      expect(res.statusCode).toBe(401);
    });
  });
});
