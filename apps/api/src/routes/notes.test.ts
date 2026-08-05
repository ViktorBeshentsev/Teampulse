import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryNoteRepository } from "../repositories/note-repository.js";
import type { NoteRepository } from "../repositories/note-repository.js";
import { noteRoutes } from "./notes.js";

const authenticatedUserId = "11111111-1111-1111-1111-111111111111";

async function buildApp() {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
  await noteRoutes(app, new InMemoryNoteRepository());
  return app;
}

function authCookies(app: Awaited<ReturnType<typeof buildApp>>) {
  return { token: app.jwt.sign({ sub: authenticatedUserId }) };
}

describe("note routes", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    app = await buildApp();
  });

  it("creates and lists a standalone note, authored by the authenticated user", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/notes",
      cookies: authCookies(app),
      payload: { body: "hello" },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json();
    expect(created.taskId).toBeUndefined();
    expect(created.authorId).toBe(authenticatedUserId);

    const listRes = await app.inject({ method: "GET", url: "/notes" });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json()).toEqual([created]);
  });

  it("ignores a client-supplied authorId and uses the authenticated user's id instead", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/notes",
      cookies: authCookies(app),
      payload: { authorId: "99999999-9999-9999-9999-999999999999", body: "hello" },
    });

    expect(res.statusCode).toBe(201);
    expect(res.json().authorId).toBe(authenticatedUserId);
  });

  it("filters by taskId", async () => {
    const taskId = "22222222-2222-2222-2222-222222222222";
    const attachedRes = await app.inject({
      method: "POST",
      url: "/notes",
      cookies: authCookies(app),
      payload: { taskId, body: "attached" },
    });
    await app.inject({
      method: "POST",
      url: "/notes",
      cookies: authCookies(app),
      payload: { body: "standalone" },
    });

    const listRes = await app.inject({ method: "GET", url: `/notes?taskId=${taskId}` });
    expect(listRes.json()).toEqual([attachedRes.json()]);
  });

  it("rejects an empty body", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/notes",
      cookies: authCookies(app),
      payload: { body: "" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 401 when creating a note without authentication", async () => {
    const res = await app.inject({ method: "POST", url: "/notes", payload: { body: "hello" } });
    expect(res.statusCode).toBe(401);
  });

  it("returns 404 for a missing note", async () => {
    const res = await app.inject({ method: "GET", url: "/notes/missing" });
    expect(res.statusCode).toBe(404);
  });

  it("returns the note for a valid id", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/notes",
      cookies: authCookies(app),
      payload: { body: "hello" },
    });
    const created = createRes.json();

    const getRes = await app.inject({ method: "GET", url: `/notes/${created.id}` });

    expect(getRes.statusCode).toBe(200);
    expect(getRes.json()).toEqual(created);
  });

  it("updates and deletes a note", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/notes",
      cookies: authCookies(app),
      payload: { body: "hello" },
    });
    const { id } = createRes.json();

    const patchRes = await app.inject({
      method: "PATCH",
      url: `/notes/${id}`,
      cookies: authCookies(app),
      payload: { body: "updated" },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().body).toBe("updated");

    const deleteRes = await app.inject({
      method: "DELETE",
      url: `/notes/${id}`,
      cookies: authCookies(app),
    });
    expect(deleteRes.statusCode).toBe(204);

    const getRes = await app.inject({ method: "GET", url: `/notes/${id}` });
    expect(getRes.statusCode).toBe(404);
  });

  it("returns 401 when updating a note without authentication", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/notes",
      cookies: authCookies(app),
      payload: { body: "hello" },
    });
    const { id } = createRes.json();

    const res = await app.inject({ method: "PATCH", url: `/notes/${id}`, payload: { body: "updated" } });

    expect(res.statusCode).toBe(401);
  });

  it("returns 401 when deleting a note without authentication", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/notes",
      cookies: authCookies(app),
      payload: { body: "hello" },
    });
    const { id } = createRes.json();

    const res = await app.inject({ method: "DELETE", url: `/notes/${id}` });

    expect(res.statusCode).toBe(401);
  });

  it("returns 404 when updating a missing note", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: "/notes/missing",
      cookies: authCookies(app),
      payload: { body: "updated" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("rejects an invalid update payload", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/notes",
      cookies: authCookies(app),
      payload: { body: "hello" },
    });
    const { id } = createRes.json();

    const res = await app.inject({
      method: "PATCH",
      url: `/notes/${id}`,
      cookies: authCookies(app),
      payload: { body: "" },
    });

    expect(res.statusCode).toBe(400);
  });

  it("returns 404 when deleting a missing note", async () => {
    const res = await app.inject({
      method: "DELETE",
      url: "/notes/missing",
      cookies: authCookies(app),
    });
    expect(res.statusCode).toBe(404);
  });

  it("propagates a non-validation error instead of swallowing it", async () => {
    const failingRepository: NoteRepository = {
      list: async () => [],
      get: async () => undefined,
      create: async () => {
        throw new Error("boom");
      },
      update: async () => undefined,
      remove: async () => false,
    };
    const customApp = Fastify();
    await customApp.register(cookie);
    await customApp.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
    await noteRoutes(customApp, failingRepository);

    const res = await customApp.inject({
      method: "POST",
      url: "/notes",
      cookies: { token: customApp.jwt.sign({ sub: authenticatedUserId }) },
      payload: { body: "hello" },
    });

    expect(res.statusCode).toBe(500);
  });
});
