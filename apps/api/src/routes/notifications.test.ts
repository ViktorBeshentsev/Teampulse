import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryNotificationRepository } from "../repositories/notification-repository.js";
import { InMemoryTaskRepository } from "../repositories/task-repository.js";
import { InMemoryUserRepository } from "../repositories/user-repository.js";
import { InMemoryWorkspaceInvitationRepository } from "../repositories/workspace-invitation-repository.js";
import { InMemoryWorkspaceRepository } from "../repositories/workspace-repository.js";
import { notificationRoutes } from "./notifications.js";

async function buildApp() {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
  const notificationRepository = new InMemoryNotificationRepository();
  const invitationRepository = new InMemoryWorkspaceInvitationRepository();
  const workspaceRepository = new InMemoryWorkspaceRepository();
  const userRepository = new InMemoryUserRepository();
  const taskRepository = new InMemoryTaskRepository();
  await notificationRoutes(app, notificationRepository, invitationRepository, workspaceRepository, userRepository, taskRepository);
  return { app, notificationRepository, invitationRepository, workspaceRepository, userRepository, taskRepository };
}

async function authCookies(ctx: Awaited<ReturnType<typeof buildApp>>) {
  const user = await ctx.userRepository.create({
    name: "Alice",
    email: `alice-${crypto.randomUUID()}@example.com`,
    passwordHash: "h",
  });
  return { cookies: { token: ctx.app.jwt.sign({ sub: user.id }) }, userId: user.id };
}

describe("notification routes", () => {
  let ctx: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    ctx = await buildApp();
  });

  describe("GET /notifications", () => {
    it("returns 401 without authentication", async () => {
      const res = await ctx.app.inject({ method: "GET", url: "/notifications" });
      expect(res.statusCode).toBe(401);
    });

    it("returns an empty list for a user with no notifications", async () => {
      const { cookies } = await authCookies(ctx);

      const res = await ctx.app.inject({ method: "GET", url: "/notifications", cookies });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual([]);
    });

    it("enriches a workspace_invitation notification with workspace name and inviter name", async () => {
      const { cookies, userId } = await authCookies(ctx);
      const inviter = await ctx.userRepository.create({ name: "Bob", email: "bob@example.com", passwordHash: "h" });
      const workspace = await ctx.workspaceRepository.create({ name: "TeamPulse", key: "TP" });
      const invitation = await ctx.invitationRepository.create({
        workspaceId: workspace.id,
        invitedUserId: userId,
        invitedByUserId: inviter.id,
      });
      await ctx.notificationRepository.create({ userId, type: "workspace_invitation", invitationId: invitation.id });

      const res = await ctx.app.inject({ method: "GET", url: "/notifications", cookies });

      expect(res.statusCode).toBe(200);
      const [notification] = res.json();
      expect(notification).toMatchObject({
        type: "workspace_invitation",
        invitationId: invitation.id,
        workspaceId: workspace.id,
        workspaceName: "TeamPulse",
        invitedByName: "Bob",
        promptedAt: null,
      });
    });

    it("enriches a task_assigned notification with task key and title", async () => {
      const { cookies, userId } = await authCookies(ctx);
      const task = await ctx.taskRepository.create({
        title: "Write docs",
        columnId: "11111111-1111-1111-1111-111111111111",
        workspaceId: "22222222-2222-2222-2222-222222222222",
        key: "TP-1",
      });
      await ctx.notificationRepository.create({ userId, type: "task_assigned", taskId: task.id });

      const res = await ctx.app.inject({ method: "GET", url: "/notifications", cookies });

      expect(res.statusCode).toBe(200);
      const [notification] = res.json();
      expect(notification).toMatchObject({ type: "task_assigned", taskId: task.id, taskKey: "TP-1", taskTitle: "Write docs" });
    });

    it("only returns the authenticated caller's own notifications", async () => {
      const { cookies } = await authCookies(ctx);
      const { userId: otherUserId } = await authCookies(ctx);
      const task = await ctx.taskRepository.create({
        title: "Someone else's ticket",
        columnId: "11111111-1111-1111-1111-111111111111",
        workspaceId: "22222222-2222-2222-2222-222222222222",
        key: "TP-1",
      });
      await ctx.notificationRepository.create({ userId: otherUserId, type: "task_assigned", taskId: task.id });

      const res = await ctx.app.inject({ method: "GET", url: "/notifications", cookies });

      expect(res.json()).toEqual([]);
    });

    it("omits a notification whose invitation was deleted (dangling reference)", async () => {
      const { cookies, userId } = await authCookies(ctx);
      await ctx.notificationRepository.create({
        userId,
        type: "workspace_invitation",
        invitationId: "00000000-0000-0000-0000-000000000000",
      });

      const res = await ctx.app.inject({ method: "GET", url: "/notifications", cookies });

      expect(res.json()).toEqual([]);
    });
  });

  describe("PATCH /notifications/:id/read", () => {
    it("returns 401 without authentication", async () => {
      const res = await ctx.app.inject({ method: "PATCH", url: "/notifications/missing/read" });
      expect(res.statusCode).toBe(401);
    });

    it("returns 404 for a missing notification", async () => {
      const { cookies } = await authCookies(ctx);

      const res = await ctx.app.inject({ method: "PATCH", url: "/notifications/missing/read", cookies });

      expect(res.statusCode).toBe(404);
    });

    it("returns 404 when the notification belongs to someone else", async () => {
      const { cookies } = await authCookies(ctx);
      const { userId: otherUserId } = await authCookies(ctx);
      const notification = await ctx.notificationRepository.create({ userId: otherUserId, type: "task_assigned", taskId: "t" });

      const res = await ctx.app.inject({ method: "PATCH", url: `/notifications/${notification.id}/read`, cookies });

      expect(res.statusCode).toBe(404);
    });

    it("marks a task_assigned notification read", async () => {
      const { cookies, userId } = await authCookies(ctx);
      const notification = await ctx.notificationRepository.create({ userId, type: "task_assigned", taskId: "t" });

      const res = await ctx.app.inject({ method: "PATCH", url: `/notifications/${notification.id}/read`, cookies });

      expect(res.statusCode).toBe(200);
      expect(res.json().readAt).toBeDefined();
    });

    it("dismisses the linked invitation when reading an undecided invitation notification", async () => {
      const { cookies, userId } = await authCookies(ctx);
      const workspace = await ctx.workspaceRepository.create({ name: "TeamPulse", key: "TP" });
      const invitation = await ctx.invitationRepository.create({ workspaceId: workspace.id, invitedUserId: userId });
      const notification = await ctx.notificationRepository.create({
        userId,
        type: "workspace_invitation",
        invitationId: invitation.id,
      });

      const res = await ctx.app.inject({ method: "PATCH", url: `/notifications/${notification.id}/read`, cookies });

      expect(res.statusCode).toBe(200);
      const dismissed = await ctx.invitationRepository.get(invitation.id);
      expect(dismissed?.dismissedAt).toBeDefined();
    });

    it("does not dismiss an already-accepted invitation", async () => {
      const { cookies, userId } = await authCookies(ctx);
      const workspace = await ctx.workspaceRepository.create({ name: "TeamPulse", key: "TP" });
      const invitation = await ctx.invitationRepository.create({ workspaceId: workspace.id, invitedUserId: userId });
      await ctx.invitationRepository.accept(invitation.id);
      const notification = await ctx.notificationRepository.create({
        userId,
        type: "workspace_invitation",
        invitationId: invitation.id,
      });

      await ctx.app.inject({ method: "PATCH", url: `/notifications/${notification.id}/read`, cookies });

      const stillAccepted = await ctx.invitationRepository.get(invitation.id);
      expect(stillAccepted?.dismissedAt).toBeUndefined();
      expect(stillAccepted?.acceptedAt).toBeDefined();
    });
  });

  describe("POST /notifications/read-all", () => {
    it("returns 401 without authentication", async () => {
      const res = await ctx.app.inject({ method: "POST", url: "/notifications/read-all" });
      expect(res.statusCode).toBe(401);
    });

    it("marks every unread notification read and dismisses any undecided invitations", async () => {
      const { cookies, userId } = await authCookies(ctx);
      const workspace = await ctx.workspaceRepository.create({ name: "TeamPulse", key: "TP" });
      const invitation = await ctx.invitationRepository.create({ workspaceId: workspace.id, invitedUserId: userId });
      await ctx.notificationRepository.create({ userId, type: "workspace_invitation", invitationId: invitation.id });
      await ctx.notificationRepository.create({ userId, type: "task_assigned", taskId: "t" });

      const res = await ctx.app.inject({ method: "POST", url: "/notifications/read-all", cookies });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ success: true });
      expect(await ctx.notificationRepository.listUnreadForUser(userId)).toHaveLength(0);
      const dismissed = await ctx.invitationRepository.get(invitation.id);
      expect(dismissed?.dismissedAt).toBeDefined();
    });

    it("only affects the authenticated caller's own notifications", async () => {
      const { cookies } = await authCookies(ctx);
      const { userId: otherUserId } = await authCookies(ctx);
      await ctx.notificationRepository.create({ userId: otherUserId, type: "task_assigned", taskId: "t" });

      await ctx.app.inject({ method: "POST", url: "/notifications/read-all", cookies });

      expect(await ctx.notificationRepository.listUnreadForUser(otherUserId)).toHaveLength(1);
    });
  });
});
