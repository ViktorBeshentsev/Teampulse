import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import type { Task, UserRole } from "@teampulse/shared";
import { describe, expect, it } from "vitest";
import type { GithubClient } from "../github/client.js";
import { InMemoryTaskRepository } from "../repositories/task-repository.js";
import { InMemoryUserRepository } from "../repositories/user-repository.js";
import { InMemoryWorkspaceMemberRepository } from "../repositories/workspace-member-repository.js";
import { githubRoutes } from "./github.js";

const COLUMN_ID = "33333333-3333-3333-3333-333333333333";
const WORKSPACE_ID = "55555555-5555-5555-5555-555555555555";

async function buildApp(github: GithubClient, repository = new InMemoryTaskRepository()) {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
  const userRepository = new InMemoryUserRepository();
  const memberRepository = new InMemoryWorkspaceMemberRepository();
  await githubRoutes(app, repository, github, userRepository, memberRepository);
  return { app, repository, userRepository, memberRepository };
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

const fakeGithub: GithubClient = {
  createIssue: async () => ({ number: 42, url: "https://github.com/o/r/issues/42" }),
  findLinkedPullRequest: async () => null,
};

describe("github routes", () => {
  it("creates a github issue for a task and links it", async () => {
    const ctx = await buildApp(fakeGithub);
    const { app, repository } = ctx;
    const task = await repository.create({ title: "Write docs", columnId: COLUMN_ID, workspaceId: WORKSPACE_ID, key: "TP-1" });

    const res = await app.inject({
      method: "POST",
      url: `/tasks/${task.id}/github-issue`,
      cookies: await authCookies(ctx),
    });

    expect(res.statusCode).toBe(201);
    const body = res.json() as Task;
    expect(body.githubIssueNumber).toBe(42);
    expect(body.githubIssueUrl).toBe("https://github.com/o/r/issues/42");
  });

  it("returns 401 when creating a github issue without authentication", async () => {
    const { app, repository } = await buildApp(fakeGithub);
    const task = await repository.create({ title: "Write docs", columnId: COLUMN_ID, workspaceId: WORKSPACE_ID, key: "TP-1" });

    const res = await app.inject({ method: "POST", url: `/tasks/${task.id}/github-issue` });

    expect(res.statusCode).toBe(401);
  });

  it("returns 403 when a regular user tries to create a github issue", async () => {
    const ctx = await buildApp(fakeGithub);
    const { app, repository } = ctx;
    const task = await repository.create({ title: "Write docs", columnId: COLUMN_ID, workspaceId: WORKSPACE_ID, key: "TP-1" });

    const res = await app.inject({
      method: "POST",
      url: `/tasks/${task.id}/github-issue`,
      cookies: await cookiesForRole(ctx, "regular"),
    });

    expect(res.statusCode).toBe(403);
  });

  it("returns 404 when creating an issue for a missing task", async () => {
    const ctx = await buildApp(fakeGithub);
    const { app } = ctx;

    const res = await app.inject({
      method: "POST",
      url: "/tasks/missing/github-issue",
      cookies: await authCookies(ctx),
    });

    expect(res.statusCode).toBe(404);
  });

  it("returns 409 when the task already has a linked issue", async () => {
    const ctx = await buildApp(fakeGithub);
    const { app, repository } = ctx;
    const task = await repository.create({ title: "Write docs", columnId: COLUMN_ID, workspaceId: WORKSPACE_ID, key: "TP-1" });
    await repository.linkGithubIssue(task.id, { number: 1, url: "https://github.com/o/r/issues/1" });

    const res = await app.inject({
      method: "POST",
      url: `/tasks/${task.id}/github-issue`,
      cookies: await authCookies(ctx),
    });

    expect(res.statusCode).toBe(409);
  });

  it("returns 404 for pr status on a missing task", async () => {
    const ctx = await buildApp(fakeGithub);

    const res = await ctx.app.inject({
      method: "GET",
      url: "/tasks/missing/github-pr",
      cookies: await authCookies(ctx),
    });

    expect(res.statusCode).toBe(404);
  });

  it("returns 401 for pr status without authentication", async () => {
    const { app } = await buildApp(fakeGithub);

    const res = await app.inject({ method: "GET", url: "/tasks/missing/github-pr" });

    expect(res.statusCode).toBe(401);
  });

  it("returns 404 for pr status on a task with no linked issue", async () => {
    const ctx = await buildApp(fakeGithub);
    const { app, repository } = ctx;
    const task = await repository.create({ title: "Write docs", columnId: COLUMN_ID, workspaceId: WORKSPACE_ID, key: "TP-1" });

    const res = await app.inject({
      method: "GET",
      url: `/tasks/${task.id}/github-pr`,
      cookies: await authCookies(ctx),
    });

    expect(res.statusCode).toBe(404);
  });

  it("returns the linked pull request status when one is found", async () => {
    const github: GithubClient = {
      createIssue: fakeGithub.createIssue,
      findLinkedPullRequest: async () => ({
        state: "open",
        url: "https://github.com/o/r/pull/7",
        title: "Fix the thing",
      }),
    };
    const ctx = await buildApp(github);
    const { app, repository } = ctx;
    const task = await repository.create({ title: "Write docs", columnId: COLUMN_ID, workspaceId: WORKSPACE_ID, key: "TP-1" });
    await repository.linkGithubIssue(task.id, { number: 42, url: "https://github.com/o/r/issues/42" });

    const res = await app.inject({
      method: "GET",
      url: `/tasks/${task.id}/github-pr`,
      cookies: await authCookies(ctx),
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ state: "open", url: "https://github.com/o/r/pull/7", title: "Fix the thing" });
  });

  describe("membership-based access control", () => {
    it("hides pr status from a regular user who isn't a member of the task's workspace", async () => {
      const ctx = await buildApp(fakeGithub);
      const { app, repository } = ctx;
      const task = await repository.create({ title: "Write docs", columnId: COLUMN_ID, workspaceId: WORKSPACE_ID, key: "TP-1" });
      await repository.linkGithubIssue(task.id, { number: 42, url: "https://github.com/o/r/issues/42" });

      const res = await app.inject({
        method: "GET",
        url: `/tasks/${task.id}/github-pr`,
        cookies: await cookiesForRole(ctx, "regular"),
      });

      expect(res.statusCode).toBe(404);
    });

    it("shows pr status to a regular user once they're a member of the task's workspace", async () => {
      const ctx = await buildApp(fakeGithub);
      const { app, repository } = ctx;
      const task = await repository.create({ title: "Write docs", columnId: COLUMN_ID, workspaceId: WORKSPACE_ID, key: "TP-1" });
      await repository.linkGithubIssue(task.id, { number: 42, url: "https://github.com/o/r/issues/42" });
      const memberCookies = await cookiesForRole(ctx, "regular");
      const [regularUser] = (await ctx.userRepository.list()).filter((user) => user.role === "regular");
      await ctx.memberRepository.addMember(WORKSPACE_ID, regularUser.id);

      const res = await app.inject({
        method: "GET",
        url: `/tasks/${task.id}/github-pr`,
        cookies: memberCookies,
      });

      expect(res.statusCode).toBe(200);
    });
  });
});
