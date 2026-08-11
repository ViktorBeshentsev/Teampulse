import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import ExcelJS from "exceljs";
import Fastify from "fastify";
import type { UserRole } from "@teampulse/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InMemoryAnalyticsRepository } from "../repositories/analytics-repository.js";
import { InMemoryBoardColumnRepository } from "../repositories/board-column-repository.js";
import { InMemorySprintRepository } from "../repositories/sprint-repository.js";
import { InMemoryTaskRepository } from "../repositories/task-repository.js";
import { InMemoryUserRepository } from "../repositories/user-repository.js";
import { InMemoryWorkspaceMemberRepository } from "../repositories/workspace-member-repository.js";
import { InMemoryWorkspaceRepository } from "../repositories/workspace-repository.js";
import { analyticsRoutes } from "./analytics.js";

const WORKSPACE_KEY = "AN";

async function buildApp() {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });

  const taskRepository = new InMemoryTaskRepository();
  const boardColumnRepository = new InMemoryBoardColumnRepository();
  const sprintRepository = new InMemorySprintRepository();
  const userRepository = new InMemoryUserRepository();
  const memberRepository = new InMemoryWorkspaceMemberRepository();
  const workspaceRepository = new InMemoryWorkspaceRepository();
  const analyticsRepository = new InMemoryAnalyticsRepository(
    taskRepository,
    boardColumnRepository,
    sprintRepository,
    userRepository,
  );
  const renderPdf = vi.fn().mockResolvedValue(Buffer.from("%PDF-fake"));

  const workspace = await workspaceRepository.create({ name: "Analytics WS", key: WORKSPACE_KEY });

  await analyticsRoutes(app, {
    analyticsRepository,
    workspaceRepository,
    userRepository,
    memberRepository,
    pdfExportConfig: { webAppUrl: "http://localhost:5173" },
    renderPdf,
  });

  return { app, userRepository, memberRepository, workspaceRepository, workspace, renderPdf };
}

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

describe("analytics routes", () => {
  let ctx: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    ctx = await buildApp();
  });

  it("returns the analytics payload for a member", async () => {
    const res = await ctx.app.inject({
      method: "GET",
      url: `/workspaces/${ctx.workspace.id}/analytics`,
      cookies: await authCookies(ctx),
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toMatchObject({ workspaceId: ctx.workspace.id, statusCounts: expect.any(Array), byAssignee: [], sprintPoints: [] });
  });

  it("returns 401 without authentication", async () => {
    const res = await ctx.app.inject({ method: "GET", url: `/workspaces/${ctx.workspace.id}/analytics` });
    expect(res.statusCode).toBe(401);
  });

  it("returns 404 for a regular user who isn't a member of the workspace", async () => {
    const res = await ctx.app.inject({
      method: "GET",
      url: `/workspaces/${ctx.workspace.id}/analytics`,
      cookies: await cookiesForRole(ctx, "regular"),
    });
    expect(res.statusCode).toBe(404);
  });

  it("exports xlsx with the correct content type and three named sheets", async () => {
    const res = await ctx.app.inject({
      method: "GET",
      url: `/workspaces/${ctx.workspace.id}/analytics/export?format=xlsx`,
      cookies: await authCookies(ctx),
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(res.headers["content-disposition"]).toContain(`${WORKSPACE_KEY}-analytics.xlsx`);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.rawPayload as unknown as ArrayBuffer);
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual(["Summary", "By Assignee", "Trend"]);
  });

  it("exports pdf using the injected renderer and the caller's auth cookie", async () => {
    const cookies = await authCookies(ctx);
    const res = await ctx.app.inject({
      method: "GET",
      url: `/workspaces/${ctx.workspace.id}/analytics/export?format=pdf`,
      cookies,
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toBe("application/pdf");
    expect(res.headers["content-disposition"]).toContain(`${WORKSPACE_KEY}-analytics.pdf`);
    expect(ctx.renderPdf).toHaveBeenCalledWith(
      expect.objectContaining({ webAppUrl: "http://localhost:5173", workspaceKey: WORKSPACE_KEY, authToken: cookies.token }),
    );
  });

  it("returns 400 for an invalid export format", async () => {
    const res = await ctx.app.inject({
      method: "GET",
      url: `/workspaces/${ctx.workspace.id}/analytics/export?format=csv`,
      cookies: await authCookies(ctx),
    });
    expect(res.statusCode).toBe(400);
  });

  it("returns 404 exporting for a non-member", async () => {
    const res = await ctx.app.inject({
      method: "GET",
      url: `/workspaces/${ctx.workspace.id}/analytics/export?format=xlsx`,
      cookies: await cookiesForRole(ctx, "regular"),
    });
    expect(res.statusCode).toBe(404);
  });
});
