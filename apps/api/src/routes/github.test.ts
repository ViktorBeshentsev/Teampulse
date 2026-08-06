import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import type { Task } from "@teampulse/shared";
import type { GithubClient } from "../github/client.js";
import { InMemoryTaskRepository } from "../repositories/task-repository.js";
import { githubRoutes } from "./github.js";

const COLUMN_ID = "33333333-3333-3333-3333-333333333333";
const WORKSPACE_ID = "55555555-5555-5555-5555-555555555555";

async function buildApp(github: GithubClient, repository = new InMemoryTaskRepository()) {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
  await githubRoutes(app, repository, github);
  return { app, repository };
}

function authCookies(app: Awaited<ReturnType<typeof buildApp>>["app"]) {
  return { token: app.jwt.sign({ sub: "test-user" }) };
}

const fakeGithub: GithubClient = {
  createIssue: async () => ({ number: 42, url: "https://github.com/o/r/issues/42" }),
  findLinkedPullRequest: async () => null,
};

describe("github routes", () => {
  it("creates a github issue for a task and links it", async () => {
    const { app, repository } = await buildApp(fakeGithub);
    const task = await repository.create({ title: "Write docs", columnId: COLUMN_ID, workspaceId: WORKSPACE_ID, key: "TP-1" });

    const res = await app.inject({
      method: "POST",
      url: `/tasks/${task.id}/github-issue`,
      cookies: authCookies(app),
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

  it("returns 404 when creating an issue for a missing task", async () => {
    const { app } = await buildApp(fakeGithub);

    const res = await app.inject({
      method: "POST",
      url: "/tasks/missing/github-issue",
      cookies: authCookies(app),
    });

    expect(res.statusCode).toBe(404);
  });

  it("returns 409 when the task already has a linked issue", async () => {
    const { app, repository } = await buildApp(fakeGithub);
    const task = await repository.create({ title: "Write docs", columnId: COLUMN_ID, workspaceId: WORKSPACE_ID, key: "TP-1" });
    await repository.linkGithubIssue(task.id, { number: 1, url: "https://github.com/o/r/issues/1" });

    const res = await app.inject({
      method: "POST",
      url: `/tasks/${task.id}/github-issue`,
      cookies: authCookies(app),
    });

    expect(res.statusCode).toBe(409);
  });

  it("returns 404 for pr status on a missing task", async () => {
    const { app } = await buildApp(fakeGithub);

    const res = await app.inject({ method: "GET", url: "/tasks/missing/github-pr" });

    expect(res.statusCode).toBe(404);
  });

  it("returns 404 for pr status on a task with no linked issue", async () => {
    const { app, repository } = await buildApp(fakeGithub);
    const task = await repository.create({ title: "Write docs", columnId: COLUMN_ID, workspaceId: WORKSPACE_ID, key: "TP-1" });

    const res = await app.inject({ method: "GET", url: `/tasks/${task.id}/github-pr` });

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
    const { app, repository } = await buildApp(github);
    const task = await repository.create({ title: "Write docs", columnId: COLUMN_ID, workspaceId: WORKSPACE_ID, key: "TP-1" });
    await repository.linkGithubIssue(task.id, { number: 42, url: "https://github.com/o/r/issues/42" });

    const res = await app.inject({ method: "GET", url: `/tasks/${task.id}/github-pr` });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ state: "open", url: "https://github.com/o/r/pull/7", title: "Fix the thing" });
  });
});
