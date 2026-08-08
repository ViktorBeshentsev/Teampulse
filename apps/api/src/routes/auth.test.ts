import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryUserRepository } from "../repositories/user-repository.js";
import { authRoutes } from "./auth.js";

async function buildApp() {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, {
    secret: "test-secret",
    cookie: { cookieName: "token", signed: false },
  });
  await authRoutes(app, new InMemoryUserRepository());
  return app;
}

function extractCookie(setCookieHeader: string | string[] | undefined): string {
  const header = Array.isArray(setCookieHeader) ? setCookieHeader[0] : setCookieHeader;
  const match = header?.match(/token=([^;]+)/);
  if (!match) {
    throw new Error("token cookie not found in Set-Cookie header");
  }
  return match[1];
}

describe("auth routes", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    app = await buildApp();
  });

  it("registers a new user and sets an auth cookie", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { name: "Alice", email: "alice@example.com", password: "password123" },
    });

    expect(res.statusCode).toBe(201);
    expect(res.json()).toEqual({
      id: expect.any(String),
      name: "Alice",
      email: "alice@example.com",
      createdAt: expect.any(String),
      role: "admin",
    });
    expect(res.headers["set-cookie"]).toBeDefined();
  });

  it("rejects registration with a password shorter than 8 characters", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { name: "Alice", email: "alice@example.com", password: "short1" },
    });

    expect(res.statusCode).toBe(400);
  });

  it("rejects registration with a duplicate email", async () => {
    await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { name: "Alice", email: "alice@example.com", password: "password123" },
    });

    const res = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { name: "Alice Two", email: "alice@example.com", password: "password456" },
    });

    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: "Email already registered" });
  });

  it("logs in with correct credentials and sets an auth cookie", async () => {
    await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { name: "Alice", email: "alice@example.com", password: "password123" },
    });

    const res = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: "alice@example.com", password: "password123" },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      id: expect.any(String),
      name: "Alice",
      email: "alice@example.com",
      createdAt: expect.any(String),
      role: "admin",
    });
    expect(res.headers["set-cookie"]).toBeDefined();
  });

  it("rejects login with a wrong password", async () => {
    await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { name: "Alice", email: "alice@example.com", password: "password123" },
    });

    const res = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: "alice@example.com", password: "wrong-password" },
    });

    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: "Invalid email or password" });
  });

  it("rejects login with an unknown email", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: "unknown@example.com", password: "password123" },
    });

    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: "Invalid email or password" });
  });

  it("logs out and clears the auth cookie", async () => {
    const res = await app.inject({ method: "POST", url: "/auth/logout" });

    expect(res.statusCode).toBe(204);
    const setCookie = res.headers["set-cookie"];
    const header = Array.isArray(setCookie) ? setCookie[0] : setCookie;
    expect(header).toMatch(/token=;/);
  });

  it("returns 401 for /auth/me when unauthenticated", async () => {
    const res = await app.inject({ method: "GET", url: "/auth/me" });

    expect(res.statusCode).toBe(401);
  });

  it("returns the current user for /auth/me when authenticated, without the password hash", async () => {
    const registerRes = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { name: "Alice", email: "alice@example.com", password: "password123" },
    });
    const token = extractCookie(registerRes.headers["set-cookie"]);

    const res = await app.inject({
      method: "GET",
      url: "/auth/me",
      cookies: { token },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toEqual({
      id: expect.any(String),
      name: "Alice",
      email: "alice@example.com",
      createdAt: expect.any(String),
      role: "admin",
    });
    expect(body.passwordHash).toBeUndefined();
  });

  it("returns 401 for PATCH /auth/me when unauthenticated", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: "/auth/me",
      payload: { avatarUrl: "/uploads/abc.png" },
    });

    expect(res.statusCode).toBe(401);
  });

  it("updates the authenticated caller's own avatarUrl", async () => {
    const registerRes = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { name: "Alice", email: "alice@example.com", password: "password123" },
    });
    const token = extractCookie(registerRes.headers["set-cookie"]);

    const res = await app.inject({
      method: "PATCH",
      url: "/auth/me",
      cookies: { token },
      payload: { avatarUrl: "/uploads/abc.png" },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ avatarUrl: "/uploads/abc.png" });

    const meRes = await app.inject({ method: "GET", url: "/auth/me", cookies: { token } });
    expect(meRes.json()).toMatchObject({ avatarUrl: "/uploads/abc.png" });
  });

  it("clears the caller's avatarUrl with an explicit null", async () => {
    const registerRes = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { name: "Alice", email: "alice@example.com", password: "password123" },
    });
    const token = extractCookie(registerRes.headers["set-cookie"]);
    await app.inject({
      method: "PATCH",
      url: "/auth/me",
      cookies: { token },
      payload: { avatarUrl: "/uploads/abc.png" },
    });

    const res = await app.inject({
      method: "PATCH",
      url: "/auth/me",
      cookies: { token },
      payload: { avatarUrl: null },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().avatarUrl).toBeUndefined();

    const meRes = await app.inject({ method: "GET", url: "/auth/me", cookies: { token } });
    expect(meRes.json().avatarUrl).toBeUndefined();
  });

  it("rejects an empty avatarUrl", async () => {
    const registerRes = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { name: "Alice", email: "alice@example.com", password: "password123" },
    });
    const token = extractCookie(registerRes.headers["set-cookie"]);

    const res = await app.inject({
      method: "PATCH",
      url: "/auth/me",
      cookies: { token },
      payload: { avatarUrl: "" },
    });

    expect(res.statusCode).toBe(400);
  });
});
