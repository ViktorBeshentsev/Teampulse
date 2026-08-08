import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import type { UserRole } from "@teampulse/shared";
import { describe, expect, it } from "vitest";
import { InMemoryUserRepository } from "../repositories/user-repository.js";
import { userRoutes } from "./users.js";

async function buildApp() {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
  const repository = new InMemoryUserRepository();
  await userRoutes(app, repository);
  return { app, repository };
}

// The very first user InMemoryUserRepository ever creates becomes admin
// (see user-repository.ts) — used as the default authenticated caller for
// every test that doesn't specifically exercise role restrictions.
async function adminCookies(ctx: Awaited<ReturnType<typeof buildApp>>) {
  const existingAdmin = (await ctx.repository.list()).find((user) => user.role === "admin");
  const admin =
    existingAdmin ?? (await ctx.repository.create({ name: "Admin", email: "admin@example.com", passwordHash: "h" }));
  return { token: ctx.app.jwt.sign({ sub: admin.id }) };
}

async function cookiesForRole(ctx: Awaited<ReturnType<typeof buildApp>>, role: UserRole) {
  await adminCookies(ctx);
  const user = await ctx.repository.create({ name: "Subject", email: "subject@example.com", passwordHash: "h" });
  await ctx.repository.setRole(user.id, role);
  return { token: ctx.app.jwt.sign({ sub: user.id }) };
}

describe("user routes", () => {
  it("lists users from the repository", async () => {
    const ctx = await buildApp();
    await ctx.repository.create({ name: "Alice", email: "alice@example.com", passwordHash: "hash" });

    const res = await ctx.app.inject({ method: "GET", url: "/users" });

    expect(res.statusCode).toBe(200);
    const users = res.json();
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ name: "Alice", email: "alice@example.com", role: "admin" });
  });

  describe("PATCH /users/:id/role", () => {
    it("lets an admin change another user's role", async () => {
      const ctx = await buildApp();
      const cookies = await adminCookies(ctx);
      const target = await ctx.repository.create({ name: "Bob", email: "bob@example.com", passwordHash: "h" });

      const res = await ctx.app.inject({
        method: "PATCH",
        url: `/users/${target.id}/role`,
        cookies,
        payload: { role: "moderator" },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().role).toBe("moderator");
    });

    it("returns 403 when a moderator tries to grant a role", async () => {
      const ctx = await buildApp();
      const modCookies = await cookiesForRole(ctx, "moderator");
      const target = await ctx.repository.create({ name: "Bob", email: "bob@example.com", passwordHash: "h" });

      const res = await ctx.app.inject({
        method: "PATCH",
        url: `/users/${target.id}/role`,
        cookies: modCookies,
        payload: { role: "admin" },
      });

      expect(res.statusCode).toBe(403);
    });

    it("returns 403 when a regular user tries to grant a role", async () => {
      const ctx = await buildApp();
      const regularCookies = await cookiesForRole(ctx, "regular");
      const target = await ctx.repository.create({ name: "Bob", email: "bob@example.com", passwordHash: "h" });

      const res = await ctx.app.inject({
        method: "PATCH",
        url: `/users/${target.id}/role`,
        cookies: regularCookies,
        payload: { role: "admin" },
      });

      expect(res.statusCode).toBe(403);
    });

    it("returns 401 without authentication", async () => {
      const ctx = await buildApp();
      const target = await ctx.repository.create({ name: "Bob", email: "bob@example.com", passwordHash: "h" });

      const res = await ctx.app.inject({
        method: "PATCH",
        url: `/users/${target.id}/role`,
        payload: { role: "admin" },
      });

      expect(res.statusCode).toBe(401);
    });

    it("returns 400 for an invalid role", async () => {
      const ctx = await buildApp();
      const cookies = await adminCookies(ctx);
      const target = await ctx.repository.create({ name: "Bob", email: "bob@example.com", passwordHash: "h" });

      const res = await ctx.app.inject({
        method: "PATCH",
        url: `/users/${target.id}/role`,
        cookies,
        payload: { role: "superadmin" },
      });

      expect(res.statusCode).toBe(400);
    });

    it("returns 404 for a missing user", async () => {
      const ctx = await buildApp();
      const cookies = await adminCookies(ctx);

      const res = await ctx.app.inject({
        method: "PATCH",
        url: "/users/missing/role",
        cookies,
        payload: { role: "moderator" },
      });

      expect(res.statusCode).toBe(404);
    });

    it("lets an admin promote a regular user straight to admin", async () => {
      const ctx = await buildApp();
      const cookies = await adminCookies(ctx);
      const target = await ctx.repository.create({ name: "Bob", email: "bob@example.com", passwordHash: "h" });

      const res = await ctx.app.inject({
        method: "PATCH",
        url: `/users/${target.id}/role`,
        cookies,
        payload: { role: "admin" },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().role).toBe("admin");
    });

    it("returns 403 when trying to change another admin's role", async () => {
      const ctx = await buildApp();
      const cookies = await adminCookies(ctx);
      const otherAdmin = await ctx.repository.create({ name: "Bob", email: "bob@example.com", passwordHash: "h" });
      await ctx.repository.setRole(otherAdmin.id, "admin");

      const res = await ctx.app.inject({
        method: "PATCH",
        url: `/users/${otherAdmin.id}/role`,
        cookies,
        payload: { role: "regular" },
      });

      expect(res.statusCode).toBe(403);
    });

    it("returns 403 when an admin tries to change their own role", async () => {
      const ctx = await buildApp();
      const cookies = await adminCookies(ctx);
      const admin = (await ctx.repository.list())[0];

      const res = await ctx.app.inject({
        method: "PATCH",
        url: `/users/${admin.id}/role`,
        cookies,
        payload: { role: "regular" },
      });

      expect(res.statusCode).toBe(403);
    });
  });
});
