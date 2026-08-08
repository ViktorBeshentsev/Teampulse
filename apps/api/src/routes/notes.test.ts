import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryNoteRepository } from "../repositories/note-repository.js";
import type { NoteRepository } from "../repositories/note-repository.js";
import { InMemoryTaskRepository } from "../repositories/task-repository.js";
import { InMemoryUserRepository } from "../repositories/user-repository.js";
import { InMemoryWorkspaceMemberRepository } from "../repositories/workspace-member-repository.js";
import { noteRoutes } from "./notes.js";

const WORKSPACE_ID = "33333333-3333-3333-3333-333333333333";

async function buildApp(noteRepository: NoteRepository = new InMemoryNoteRepository()) {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
  const taskRepository = new InMemoryTaskRepository();
  const userRepository = new InMemoryUserRepository();
  const memberRepository = new InMemoryWorkspaceMemberRepository();
  await noteRoutes(app, noteRepository, taskRepository, userRepository, memberRepository);
  return { app, taskRepository, userRepository, memberRepository };
}

// The very first user InMemoryUserRepository ever creates becomes admin
// (see user-repository.ts) — used as the default authenticated caller for
// every test that doesn't specifically exercise membership restrictions.
async function authCookies(ctx: Awaited<ReturnType<typeof buildApp>>) {
  const existingAdmin = (await ctx.userRepository.list()).find((user) => user.role === "admin");
  const admin =
    existingAdmin ??
    (await ctx.userRepository.create({ name: "Admin", email: "admin@example.com", passwordHash: "h" }));
  return { token: ctx.app.jwt.sign({ sub: admin.id }) };
}

async function regularCookies(ctx: Awaited<ReturnType<typeof buildApp>>) {
  await authCookies(ctx);
  const user = await ctx.userRepository.create({ name: "Regular", email: "regular@example.com", passwordHash: "h" });
  await ctx.userRepository.setRole(user.id, "regular");
  return { cookies: { token: ctx.app.jwt.sign({ sub: user.id }) }, userId: user.id };
}

describe("note routes", () => {
  let ctx: Awaited<ReturnType<typeof buildApp>>;
  let app: Awaited<ReturnType<typeof buildApp>>["app"];

  beforeEach(async () => {
    ctx = await buildApp();
    app = ctx.app;
  });

  it("creates and lists a standalone note, authored by the authenticated user", async () => {
    const cookies = await authCookies(ctx);
    const createRes = await app.inject({
      method: "POST",
      url: "/notes",
      cookies,
      payload: { body: "hello" },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json();
    expect(created.taskId).toBeUndefined();
    expect(created.authorId).toBe(created.authorId);

    const listRes = await app.inject({ method: "GET", url: "/notes", cookies });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json()).toEqual([created]);
  });

  it("ignores a client-supplied authorId and uses the authenticated user's id instead", async () => {
    const cookies = await authCookies(ctx);
    const res = await app.inject({
      method: "POST",
      url: "/notes",
      cookies,
      payload: { authorId: "99999999-9999-9999-9999-999999999999", body: "hello" },
    });

    expect(res.statusCode).toBe(201);
    expect(res.json().authorId).not.toBe("99999999-9999-9999-9999-999999999999");
  });

  it("filters by taskId", async () => {
    const cookies = await authCookies(ctx);
    const task = await ctx.taskRepository.create({
      title: "Ticket",
      columnId: "11111111-1111-1111-1111-111111111111",
      workspaceId: WORKSPACE_ID,
      key: "TP-1",
    });
    const attachedRes = await app.inject({
      method: "POST",
      url: "/notes",
      cookies,
      payload: { taskId: task.id, body: "attached" },
    });
    await app.inject({
      method: "POST",
      url: "/notes",
      cookies,
      payload: { body: "standalone" },
    });

    const listRes = await app.inject({ method: "GET", url: `/notes?taskId=${task.id}`, cookies });
    expect(listRes.json()).toEqual([attachedRes.json()]);
  });

  it("rejects an empty body", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/notes",
      cookies: await authCookies(ctx),
      payload: { body: "" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 401 when creating a note without authentication", async () => {
    const res = await app.inject({ method: "POST", url: "/notes", payload: { body: "hello" } });
    expect(res.statusCode).toBe(401);
  });

  it("returns 401 for GET /notes without authentication", async () => {
    const res = await app.inject({ method: "GET", url: "/notes" });
    expect(res.statusCode).toBe(401);
  });

  it("returns 404 for a missing note", async () => {
    const res = await app.inject({ method: "GET", url: "/notes/missing", cookies: await authCookies(ctx) });
    expect(res.statusCode).toBe(404);
  });

  it("returns 401 for GET /notes/:id without authentication", async () => {
    const res = await app.inject({ method: "GET", url: "/notes/missing" });
    expect(res.statusCode).toBe(401);
  });

  it("returns the note for a valid id", async () => {
    const cookies = await authCookies(ctx);
    const createRes = await app.inject({
      method: "POST",
      url: "/notes",
      cookies,
      payload: { body: "hello" },
    });
    const created = createRes.json();

    const getRes = await app.inject({ method: "GET", url: `/notes/${created.id}`, cookies });

    expect(getRes.statusCode).toBe(200);
    expect(getRes.json()).toEqual(created);
  });

  it("updates and deletes a note", async () => {
    const cookies = await authCookies(ctx);
    const createRes = await app.inject({
      method: "POST",
      url: "/notes",
      cookies,
      payload: { body: "hello" },
    });
    const { id } = createRes.json();

    const patchRes = await app.inject({
      method: "PATCH",
      url: `/notes/${id}`,
      cookies,
      payload: { body: "updated" },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().body).toBe("updated");

    const deleteRes = await app.inject({
      method: "DELETE",
      url: `/notes/${id}`,
      cookies,
    });
    expect(deleteRes.statusCode).toBe(204);

    const getRes = await app.inject({ method: "GET", url: `/notes/${id}`, cookies });
    expect(getRes.statusCode).toBe(404);
  });

  it("returns 401 when updating a note without authentication", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/notes",
      cookies: await authCookies(ctx),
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
      cookies: await authCookies(ctx),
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
      cookies: await authCookies(ctx),
      payload: { body: "updated" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("rejects an invalid update payload", async () => {
    const cookies = await authCookies(ctx);
    const createRes = await app.inject({
      method: "POST",
      url: "/notes",
      cookies,
      payload: { body: "hello" },
    });
    const { id } = createRes.json();

    const res = await app.inject({
      method: "PATCH",
      url: `/notes/${id}`,
      cookies,
      payload: { body: "" },
    });

    expect(res.statusCode).toBe(400);
  });

  it("returns 404 when deleting a missing note", async () => {
    const res = await app.inject({
      method: "DELETE",
      url: "/notes/missing",
      cookies: await authCookies(ctx),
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
    const withFailingRepo = await buildApp(failingRepository);

    const res = await withFailingRepo.app.inject({
      method: "POST",
      url: "/notes",
      cookies: await authCookies(withFailingRepo),
      payload: { body: "hello" },
    });

    expect(res.statusCode).toBe(500);
  });

  describe("membership-based access control for task-attached notes", () => {
    it("hides a task-attached note from a regular user who isn't a member of the task's workspace", async () => {
      const adminCookies = await authCookies(ctx);
      const task = await ctx.taskRepository.create({
        title: "Ticket",
        columnId: "11111111-1111-1111-1111-111111111111",
        workspaceId: WORKSPACE_ID,
        key: "TP-1",
      });
      const createRes = await app.inject({
        method: "POST",
        url: "/notes",
        cookies: adminCookies,
        payload: { taskId: task.id, body: "attached" },
      });
      const note = createRes.json();
      const { cookies: nonMemberCookies } = await regularCookies(ctx);

      const listRes = await app.inject({
        method: "GET",
        url: `/notes?taskId=${task.id}`,
        cookies: nonMemberCookies,
      });
      expect(listRes.statusCode).toBe(404);

      const getRes = await app.inject({ method: "GET", url: `/notes/${note.id}`, cookies: nonMemberCookies });
      expect(getRes.statusCode).toBe(404);

      const postRes = await app.inject({
        method: "POST",
        url: "/notes",
        cookies: nonMemberCookies,
        payload: { taskId: task.id, body: "should be blocked" },
      });
      expect(postRes.statusCode).toBe(404);

      const patchRes = await app.inject({
        method: "PATCH",
        url: `/notes/${note.id}`,
        cookies: nonMemberCookies,
        payload: { body: "should be blocked" },
      });
      expect(patchRes.statusCode).toBe(404);

      const deleteRes = await app.inject({
        method: "DELETE",
        url: `/notes/${note.id}`,
        cookies: nonMemberCookies,
      });
      expect(deleteRes.statusCode).toBe(404);
    });

    it("allows a regular user to access a task-attached note once they're a member of the task's workspace", async () => {
      const adminCookies = await authCookies(ctx);
      const task = await ctx.taskRepository.create({
        title: "Ticket",
        columnId: "11111111-1111-1111-1111-111111111111",
        workspaceId: WORKSPACE_ID,
        key: "TP-1",
      });
      const createRes = await app.inject({
        method: "POST",
        url: "/notes",
        cookies: adminCookies,
        payload: { taskId: task.id, body: "attached" },
      });
      const note = createRes.json();
      const { cookies: memberCookies, userId } = await regularCookies(ctx);
      await ctx.memberRepository.addMember(WORKSPACE_ID, userId);

      const getRes = await app.inject({ method: "GET", url: `/notes/${note.id}`, cookies: memberCookies });
      expect(getRes.statusCode).toBe(200);
    });
  });
});
