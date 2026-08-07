import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryTaskRepository } from "../repositories/task-repository.js";
import { InMemoryWorkspaceRepository } from "../repositories/workspace-repository.js";
import { epicRoutes } from "./epics.js";

async function buildApp() {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
  const taskRepository = new InMemoryTaskRepository();
  const workspaceRepository = new InMemoryWorkspaceRepository();
  await epicRoutes(app, taskRepository, workspaceRepository);
  return { app, taskRepository, workspaceRepository };
}

function authCookies(app: Awaited<ReturnType<typeof buildApp>>["app"]) {
  return { token: app.jwt.sign({ sub: "test-user" }) };
}

describe("epic routes", () => {
  let app: Awaited<ReturnType<typeof buildApp>>["app"];
  let taskRepository: Awaited<ReturnType<typeof buildApp>>["taskRepository"];
  let workspaceRepository: Awaited<ReturnType<typeof buildApp>>["workspaceRepository"];
  let workspaceId: string;

  beforeEach(async () => {
    ({ app, taskRepository, workspaceRepository } = await buildApp());
    const workspace = await workspaceRepository.create({ name: "TeamPulse", key: "TP" });
    workspaceId = workspace.id;
  });

  it("creates an epic with a distinct 'E'-prefixed key, no columnId, and no story points", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${workspaceId}/epics`,
      cookies: authCookies(app),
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
      cookies: authCookies(app),
      payload: { title: "Epic two" },
    });

    expect(res.json().key).toBe("TP-E2");
  });

  it("rejects an empty title", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/workspaces/${workspaceId}/epics`,
      cookies: authCookies(app),
      payload: { title: "" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 400 for a nonexistent workspace", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/workspaces/00000000-0000-0000-0000-000000000000/epics",
      cookies: authCookies(app),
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

  it("lists only epics for the workspace, excluding regular tasks", async () => {
    await app.inject({
      method: "POST",
      url: `/workspaces/${workspaceId}/epics`,
      cookies: authCookies(app),
      payload: { title: "Epic one" },
    });
    await taskRepository.create({
      title: "A regular task",
      columnId: "11111111-1111-1111-1111-111111111111",
      workspaceId,
      key: "TP-99",
    });

    const listRes = await app.inject({ method: "GET", url: `/workspaces/${workspaceId}/epics` });
    const epics = listRes.json();
    expect(epics).toHaveLength(1);
    expect(epics[0]).toMatchObject({ title: "Epic one", isEpic: true });
  });
});
