import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import { beforeEach, describe, expect, it } from "vitest";
import { requireAuth } from "./require-auth.js";

async function buildApp() {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, {
    secret: "test-secret",
    cookie: { cookieName: "token", signed: false },
  });
  app.get("/protected", { preHandler: requireAuth }, async (request) => {
    return { userId: request.user?.id };
  });
  return app;
}

describe("requireAuth", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    app = await buildApp();
  });

  it("sets request.user and proceeds when the token cookie is valid", async () => {
    const token = app.jwt.sign({ sub: "user-1" });

    const res = await app.inject({ method: "GET", url: "/protected", cookies: { token } });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ userId: "user-1" });
  });

  it("sets request.user and proceeds when the token is a bearer header", async () => {
    const token = app.jwt.sign({ sub: "user-2" });

    const res = await app.inject({
      method: "GET",
      url: "/protected",
      headers: { authorization: `Bearer ${token}` },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ userId: "user-2" });
  });

  it("returns 401 when no token is present", async () => {
    const res = await app.inject({ method: "GET", url: "/protected" });

    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: "Unauthorized" });
  });

  it("returns 401 when the token is invalid", async () => {
    const res = await app.inject({ method: "GET", url: "/protected", cookies: { token: "garbage" } });

    expect(res.statusCode).toBe(401);
  });

  it("returns 401 when the token is expired", async () => {
    const token = app.jwt.sign({ sub: "user-1" }, { expiresIn: "-1s" });

    const res = await app.inject({ method: "GET", url: "/protected", cookies: { token } });

    expect(res.statusCode).toBe(401);
  });
});
