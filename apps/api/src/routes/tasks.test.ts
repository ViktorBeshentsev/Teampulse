import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryTaskRepository } from "../repositories/task-repository.js";
import type { TaskRepository } from "../repositories/task-repository.js";
import { taskRoutes } from "./tasks.js";

async function buildApp() {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
  await taskRoutes(app, new InMemoryTaskRepository());
  return app;
}

function authCookies(app: Awaited<ReturnType<typeof buildApp>>) {
  return { token: app.jwt.sign({ sub: "test-user" }) };
}

describe("task routes", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    app = await buildApp();
  });

  it("creates and lists a task", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/tasks",
      cookies: authCookies(app),
      payload: { title: "Write docs" },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json();
    expect(created.status).toBe("todo");
    expect(created.priority).toBe("medium");

    const listRes = await app.inject({ method: "GET", url: "/tasks" });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json()).toEqual([created]);
  });

  it("rejects an empty title", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/tasks",
      cookies: authCookies(app),
      payload: { title: "" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 404 for a missing task", async () => {
    const res = await app.inject({ method: "GET", url: "/tasks/missing" });
    expect(res.statusCode).toBe(404);
  });

  it("updates and deletes a task", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/tasks",
      cookies: authCookies(app),
      payload: { title: "Write docs" },
    });
    const { id } = createRes.json();

    const patchRes = await app.inject({
      method: "PATCH",
      url: `/tasks/${id}`,
      cookies: authCookies(app),
      payload: { status: "done" },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().status).toBe("done");

    const deleteRes = await app.inject({
      method: "DELETE",
      url: `/tasks/${id}`,
      cookies: authCookies(app),
    });
    expect(deleteRes.statusCode).toBe(204);

    const getRes = await app.inject({ method: "GET", url: `/tasks/${id}` });
    expect(getRes.statusCode).toBe(404);
  });

  it("returns the task for a valid id", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/tasks",
      cookies: authCookies(app),
      payload: { title: "Write docs" },
    });
    const created = createRes.json();

    const getRes = await app.inject({ method: "GET", url: `/tasks/${created.id}` });

    expect(getRes.statusCode).toBe(200);
    expect(getRes.json()).toEqual(created);
  });

  it("rejects an invalid status filter", async () => {
    const res = await app.inject({ method: "GET", url: "/tasks?status=bogus" });
    expect(res.statusCode).toBe(400);
  });

  it("rejects an invalid priority filter", async () => {
    const res = await app.inject({ method: "GET", url: "/tasks?priority=bogus" });
    expect(res.statusCode).toBe(400);
  });

  it("filters by priority", async () => {
    await app.inject({
      method: "POST",
      url: "/tasks",
      cookies: authCookies(app),
      payload: { title: "Low", priority: "low" },
    });
    const highRes = await app.inject({
      method: "POST",
      url: "/tasks",
      cookies: authCookies(app),
      payload: { title: "High", priority: "high" },
    });
    const high = highRes.json();

    const listRes = await app.inject({ method: "GET", url: "/tasks?priority=high" });
    expect(listRes.json()).toEqual([high]);
  });

  it("returns 404 when updating a missing task", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: "/tasks/missing",
      cookies: authCookies(app),
      payload: { status: "done" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("rejects an invalid update payload", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/tasks",
      cookies: authCookies(app),
      payload: { title: "Write docs" },
    });
    const { id } = createRes.json();

    const res = await app.inject({
      method: "PATCH",
      url: `/tasks/${id}`,
      cookies: authCookies(app),
      payload: {},
    });

    expect(res.statusCode).toBe(400);
  });

  it("returns 404 when deleting a missing task", async () => {
    const res = await app.inject({
      method: "DELETE",
      url: "/tasks/missing",
      cookies: authCookies(app),
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 401 when creating a task without authentication", async () => {
    const res = await app.inject({ method: "POST", url: "/tasks", payload: { title: "Write docs" } });
    expect(res.statusCode).toBe(401);
  });

  it("returns 401 when updating a task without authentication", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/tasks",
      cookies: authCookies(app),
      payload: { title: "Write docs" },
    });
    const { id } = createRes.json();

    const res = await app.inject({ method: "PATCH", url: `/tasks/${id}`, payload: { status: "done" } });

    expect(res.statusCode).toBe(401);
  });

  it("returns 401 when deleting a task without authentication", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/tasks",
      cookies: authCookies(app),
      payload: { title: "Write docs" },
    });
    const { id } = createRes.json();

    const res = await app.inject({ method: "DELETE", url: `/tasks/${id}` });

    expect(res.statusCode).toBe(401);
  });

  it("propagates a non-validation error instead of swallowing it", async () => {
    const failingRepository: TaskRepository = {
      list: async () => [],
      get: async () => undefined,
      create: async () => {
        throw new Error("boom");
      },
      update: async () => undefined,
      remove: async () => false,
      linkGithubIssue: async () => undefined,
    };
    const customApp = Fastify();
    await customApp.register(cookie);
    await customApp.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
    await taskRoutes(customApp, failingRepository);

    const res = await customApp.inject({
      method: "POST",
      url: "/tasks",
      cookies: { token: customApp.jwt.sign({ sub: "test-user" }) },
      payload: { title: "Write docs" },
    });

    expect(res.statusCode).toBe(500);
  });
});
