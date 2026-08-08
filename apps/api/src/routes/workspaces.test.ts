import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import type { UserRole } from "@teampulse/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryBoardColumnRepository } from "../repositories/board-column-repository.js";
import { InMemoryBoardRepository } from "../repositories/board-repository.js";
import { InMemorySprintRepository } from "../repositories/sprint-repository.js";
import { InMemoryTaskRepository } from "../repositories/task-repository.js";
import type { TaskRepository } from "../repositories/task-repository.js";
import { InMemoryUserRepository } from "../repositories/user-repository.js";
import { InMemoryWorkspaceMemberRepository } from "../repositories/workspace-member-repository.js";
import { InMemoryWorkspaceRepository } from "../repositories/workspace-repository.js";
import type { WorkspaceRepository } from "../repositories/workspace-repository.js";
import { workspaceRoutes } from "./workspaces.js";

async function buildApp(taskRepository: TaskRepository = new InMemoryTaskRepository()) {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
  const workspaceRepository: WorkspaceRepository = new InMemoryWorkspaceRepository();
  const boardRepository = new InMemoryBoardRepository();
  const boardColumnRepository = new InMemoryBoardColumnRepository();
  const sprintRepository = new InMemorySprintRepository();
  const userRepository = new InMemoryUserRepository();
  const memberRepository = new InMemoryWorkspaceMemberRepository();
  await workspaceRoutes(
    app,
    workspaceRepository,
    taskRepository,
    boardRepository,
    boardColumnRepository,
    sprintRepository,
    userRepository,
    memberRepository,
  );
  return { app, boardRepository, boardColumnRepository, sprintRepository, userRepository, memberRepository };
}

// The very first user InMemoryUserRepository ever creates becomes admin
// (see user-repository.ts) — used as the default authenticated caller for
// every test that doesn't specifically exercise role restrictions. Reuses
// the same admin across repeated calls for the same ctx (a test may need to
// authenticate more than once) rather than creating a new user each time,
// since only the very first user created ever gets the admin role.
async function adminCookies(ctx: Awaited<ReturnType<typeof buildApp>>) {
  const existingAdmin = (await ctx.userRepository.list()).find((user) => user.role === "admin");
  const admin =
    existingAdmin ??
    (await ctx.userRepository.create({ name: "Admin", email: "admin@example.com", passwordHash: "h" }));
  return { token: ctx.app.jwt.sign({ sub: admin.id }) };
}

async function cookiesForRole(ctx: Awaited<ReturnType<typeof buildApp>>, role: UserRole) {
  // Ensure an admin already exists first so this test subject never
  // accidentally becomes the auto-promoted first user.
  await adminCookies(ctx);
  const user = await ctx.userRepository.create({ name: "Subject", email: "subject@example.com", passwordHash: "h" });
  await ctx.userRepository.setRole(user.id, role);
  return { token: ctx.app.jwt.sign({ sub: user.id }) };
}

describe("workspace routes", () => {
  let ctx: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    ctx = await buildApp();
  });

  it("creates and lists a workspace", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: await adminCookies(ctx),
      payload: { name: "TeamPulse", key: "TP" },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json();
    expect(created).toMatchObject({ name: "TeamPulse", key: "TP" });

    const listRes = await ctx.app.inject({ method: "GET", url: "/workspaces", cookies: await adminCookies(ctx) });
    expect(listRes.json()).toEqual([created]);
  });

  it("also creates a Backlog board alongside the workspace", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: await adminCookies(ctx),
      payload: { name: "TeamPulse", key: "TP" },
    });
    const workspace = createRes.json();

    const boards = await ctx.boardRepository.listByWorkspace(workspace.id);
    const backlog = boards.find((b) => b.name === "Backlog")!;
    expect(backlog).toBeDefined();
    expect(backlog.type).toBe("backlog");

    const columns = await ctx.boardColumnRepository.listByBoard(backlog.id);
    expect(columns.map((c) => c.label)).toEqual(["Backlog"]);
  });

  it("auto-provisions only the current quarter's sprints alongside the workspace — not next quarter, and not the full history back to the epoch", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: await adminCookies(ctx),
      payload: { name: "TeamPulse", key: "TP" },
    });
    const workspace = createRes.json();

    const sprints = await ctx.sprintRepository.listByWorkspace(workspace.id);
    expect(sprints.length).toBeGreaterThan(0);
    expect(sprints[0].quarterLabel).not.toBe("2026Q1");
    const quarterLabels = new Set(sprints.map((s) => s.quarterLabel));
    expect(quarterLabels.size).toBe(1);
  });

  it("rejects an invalid key format", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: await adminCookies(ctx),
      payload: { name: "TeamPulse", key: "tp" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 409 for a duplicate key", async () => {
    await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: await adminCookies(ctx),
      payload: { name: "TeamPulse", key: "TP" },
    });

    const res = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: await adminCookies(ctx),
      payload: { name: "Other", key: "TP" },
    });
    expect(res.statusCode).toBe(409);
  });

  it("returns 401 when creating a workspace without authentication", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      payload: { name: "TeamPulse", key: "TP" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("returns 403 when a moderator tries to create a workspace", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: await cookiesForRole(ctx, "moderator"),
      payload: { name: "TeamPulse", key: "TP" },
    });
    expect(res.statusCode).toBe(403);
  });

  it("returns 403 when a regular user tries to create a workspace", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: await cookiesForRole(ctx, "regular"),
      payload: { name: "TeamPulse", key: "TP" },
    });
    expect(res.statusCode).toBe(403);
  });

  it("returns 404 for a missing workspace", async () => {
    const res = await ctx.app.inject({
      method: "GET",
      url: "/workspaces/missing",
      cookies: await adminCookies(ctx),
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 401 for GET /workspaces/:id without authentication", async () => {
    const res = await ctx.app.inject({ method: "GET", url: "/workspaces/missing" });
    expect(res.statusCode).toBe(401);
  });

  it("returns 401 for GET /workspaces without authentication", async () => {
    const res = await ctx.app.inject({ method: "GET", url: "/workspaces" });
    expect(res.statusCode).toBe(401);
  });

  it("renames a workspace", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: await adminCookies(ctx),
      payload: { name: "TeamPulse", key: "TP" },
    });
    const { id } = createRes.json();

    const patchRes = await ctx.app.inject({
      method: "PATCH",
      url: `/workspaces/${id}`,
      cookies: await adminCookies(ctx),
      payload: { name: "Renamed" },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().name).toBe("Renamed");
  });

  it("allows a moderator who is a member to rename a workspace", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: await adminCookies(ctx),
      payload: { name: "TeamPulse", key: "TP" },
    });
    const { id } = createRes.json();
    const moderatorCookies = await cookiesForRole(ctx, "moderator");
    const [moderator] = (await ctx.userRepository.list()).filter((user) => user.role === "moderator");
    await ctx.memberRepository.addMember(id, moderator.id);

    const patchRes = await ctx.app.inject({
      method: "PATCH",
      url: `/workspaces/${id}`,
      cookies: moderatorCookies,
      payload: { name: "Renamed" },
    });
    expect(patchRes.statusCode).toBe(200);
  });

  it("returns 404 when a moderator who isn't a member tries to rename a workspace", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: await adminCookies(ctx),
      payload: { name: "TeamPulse", key: "TP" },
    });
    const { id } = createRes.json();

    const patchRes = await ctx.app.inject({
      method: "PATCH",
      url: `/workspaces/${id}`,
      cookies: await cookiesForRole(ctx, "moderator"),
      payload: { name: "Renamed" },
    });
    expect(patchRes.statusCode).toBe(404);
  });

  it("returns 403 when a regular user tries to rename a workspace", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: await adminCookies(ctx),
      payload: { name: "TeamPulse", key: "TP" },
    });
    const { id } = createRes.json();

    const patchRes = await ctx.app.inject({
      method: "PATCH",
      url: `/workspaces/${id}`,
      cookies: await cookiesForRole(ctx, "regular"),
      payload: { name: "Renamed" },
    });
    expect(patchRes.statusCode).toBe(403);
  });

  it("returns 404 when renaming a missing workspace", async () => {
    const res = await ctx.app.inject({
      method: "PATCH",
      url: "/workspaces/missing",
      cookies: await adminCookies(ctx),
      payload: { name: "Renamed" },
    });
    expect(res.statusCode).toBe(404);
  });

  it("blocks changing the key once the workspace has a ticket", async () => {
    const taskRepository = new InMemoryTaskRepository();
    const withTasks = await buildApp(taskRepository);
    const createRes = await withTasks.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: await adminCookies(withTasks),
      payload: { name: "TeamPulse", key: "TP" },
    });
    const workspace = createRes.json();
    await taskRepository.create({
      title: "Existing ticket",
      columnId: "33333333-3333-3333-3333-333333333333",
      workspaceId: workspace.id,
      key: "TP-1",
    });

    const res = await withTasks.app.inject({
      method: "PATCH",
      url: `/workspaces/${workspace.id}`,
      cookies: await adminCookies(withTasks),
      payload: { key: "NEW" },
    });
    expect(res.statusCode).toBe(409);
  });

  it("allows renaming (not changing the key) even with existing tickets", async () => {
    const taskRepository = new InMemoryTaskRepository();
    const withTasks = await buildApp(taskRepository);
    const createRes = await withTasks.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: await adminCookies(withTasks),
      payload: { name: "TeamPulse", key: "TP" },
    });
    const workspace = createRes.json();
    await taskRepository.create({
      title: "Existing ticket",
      columnId: "33333333-3333-3333-3333-333333333333",
      workspaceId: workspace.id,
      key: "TP-1",
    });

    const res = await withTasks.app.inject({
      method: "PATCH",
      url: `/workspaces/${workspace.id}`,
      cookies: await adminCookies(withTasks),
      payload: { name: "Renamed" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().name).toBe("Renamed");
  });

  it("returns 401 when renaming a workspace without authentication", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: await adminCookies(ctx),
      payload: { name: "TeamPulse", key: "TP" },
    });
    const { id } = createRes.json();

    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/workspaces/${id}`,
      payload: { name: "Renamed" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("deletes a workspace", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: await adminCookies(ctx),
      payload: { name: "TeamPulse", key: "TP" },
    });
    const { id } = createRes.json();

    const deleteRes = await ctx.app.inject({
      method: "DELETE",
      url: `/workspaces/${id}`,
      cookies: await adminCookies(ctx),
    });
    expect(deleteRes.statusCode).toBe(204);

    const getRes = await ctx.app.inject({
      method: "GET",
      url: `/workspaces/${id}`,
      cookies: await adminCookies(ctx),
    });
    expect(getRes.statusCode).toBe(404);
  });

  it("returns 403 when a moderator tries to delete a workspace", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: await adminCookies(ctx),
      payload: { name: "TeamPulse", key: "TP" },
    });
    const { id } = createRes.json();

    const res = await ctx.app.inject({
      method: "DELETE",
      url: `/workspaces/${id}`,
      cookies: await cookiesForRole(ctx, "moderator"),
    });
    expect(res.statusCode).toBe(403);
  });

  it("returns 404 when deleting a missing workspace", async () => {
    const res = await ctx.app.inject({
      method: "DELETE",
      url: "/workspaces/missing",
      cookies: await adminCookies(ctx),
    });
    expect(res.statusCode).toBe(404);
  });

  it("returns 401 when deleting a workspace without authentication", async () => {
    const createRes = await ctx.app.inject({
      method: "POST",
      url: "/workspaces",
      cookies: await adminCookies(ctx),
      payload: { name: "TeamPulse", key: "TP" },
    });
    const { id } = createRes.json();

    const res = await ctx.app.inject({ method: "DELETE", url: `/workspaces/${id}` });
    expect(res.statusCode).toBe(401);
  });

  describe("membership-based access control", () => {
    it("hides a workspace from a regular user who isn't a member", async () => {
      const createRes = await ctx.app.inject({
        method: "POST",
        url: "/workspaces",
        cookies: await adminCookies(ctx),
        payload: { name: "TeamPulse", key: "TP" },
      });
      const workspace = createRes.json();
      const regularCookies = await cookiesForRole(ctx, "regular");

      const getRes = await ctx.app.inject({
        method: "GET",
        url: `/workspaces/${workspace.id}`,
        cookies: regularCookies,
      });
      expect(getRes.statusCode).toBe(404);

      const listRes = await ctx.app.inject({ method: "GET", url: "/workspaces", cookies: regularCookies });
      expect(listRes.json()).toEqual([]);
    });

    it("shows a workspace to a regular user once they're a member", async () => {
      const createRes = await ctx.app.inject({
        method: "POST",
        url: "/workspaces",
        cookies: await adminCookies(ctx),
        payload: { name: "TeamPulse", key: "TP" },
      });
      const workspace = createRes.json();
      const regularCookies = await cookiesForRole(ctx, "regular");
      const [regularUser] = (await ctx.userRepository.list()).filter((user) => user.role === "regular");
      await ctx.memberRepository.addMember(workspace.id, regularUser.id);

      const getRes = await ctx.app.inject({
        method: "GET",
        url: `/workspaces/${workspace.id}`,
        cookies: regularCookies,
      });
      expect(getRes.statusCode).toBe(200);

      const listRes = await ctx.app.inject({ method: "GET", url: "/workspaces", cookies: regularCookies });
      expect(listRes.json()).toEqual([workspace]);
    });

    it("hides a workspace from a moderator who isn't a member", async () => {
      const createRes = await ctx.app.inject({
        method: "POST",
        url: "/workspaces",
        cookies: await adminCookies(ctx),
        payload: { name: "TeamPulse", key: "TP" },
      });
      const workspace = createRes.json();
      const moderatorCookies = await cookiesForRole(ctx, "moderator");

      const getRes = await ctx.app.inject({
        method: "GET",
        url: `/workspaces/${workspace.id}`,
        cookies: moderatorCookies,
      });
      expect(getRes.statusCode).toBe(404);

      const listRes = await ctx.app.inject({ method: "GET", url: "/workspaces", cookies: moderatorCookies });
      expect(listRes.json()).toEqual([]);
    });

    it("shows a workspace to a moderator once they're a member — only admin bypasses membership", async () => {
      const createRes = await ctx.app.inject({
        method: "POST",
        url: "/workspaces",
        cookies: await adminCookies(ctx),
        payload: { name: "TeamPulse", key: "TP" },
      });
      const workspace = createRes.json();
      const moderatorCookies = await cookiesForRole(ctx, "moderator");
      const [moderator] = (await ctx.userRepository.list()).filter((user) => user.role === "moderator");
      await ctx.memberRepository.addMember(workspace.id, moderator.id);

      const getRes = await ctx.app.inject({
        method: "GET",
        url: `/workspaces/${workspace.id}`,
        cookies: moderatorCookies,
      });
      expect(getRes.statusCode).toBe(200);

      const listRes = await ctx.app.inject({ method: "GET", url: "/workspaces", cookies: moderatorCookies });
      expect(listRes.json()).toEqual([workspace]);
    });
  });
});
