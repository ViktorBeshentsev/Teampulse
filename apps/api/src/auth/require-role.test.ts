import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryUserRepository } from "../repositories/user-repository.js";
import { requireAuth } from "./require-auth.js";
import { requireRole } from "./require-role.js";

async function buildApp(userRepository: InMemoryUserRepository) {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, {
    secret: "test-secret",
    cookie: { cookieName: "token", signed: false },
  });
  app.get(
    "/admin-only",
    { preHandler: [requireAuth, requireRole(userRepository, "admin")] },
    async (request) => ({ userId: request.user.id }),
  );
  return app;
}

describe("requireRole", () => {
  let userRepository: InMemoryUserRepository;
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(async () => {
    userRepository = new InMemoryUserRepository();
    app = await buildApp(userRepository);
  });

  it("proceeds when the caller has an allowed role", async () => {
    const admin = await userRepository.create({ name: "Alice", email: "alice@example.com", passwordHash: "hash" });
    const token = app.jwt.sign({ sub: admin.id });

    const res = await app.inject({ method: "GET", url: "/admin-only", cookies: { token } });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ userId: admin.id });
  });

  it("returns 403 when the caller's role isn't allowed", async () => {
    await userRepository.create({ name: "Alice", email: "alice@example.com", passwordHash: "hash" });
    const regular = await userRepository.create({ name: "Bob", email: "bob@example.com", passwordHash: "hash" });
    const token = app.jwt.sign({ sub: regular.id });

    const res = await app.inject({ method: "GET", url: "/admin-only", cookies: { token } });

    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual({ error: "Forbidden" });
  });

  it("returns 403 when the token's user no longer exists", async () => {
    const token = app.jwt.sign({ sub: "missing-user" });

    const res = await app.inject({ method: "GET", url: "/admin-only", cookies: { token } });

    expect(res.statusCode).toBe(403);
  });

  it("returns 401 before the role check when there is no token", async () => {
    const res = await app.inject({ method: "GET", url: "/admin-only" });

    expect(res.statusCode).toBe(401);
  });
});
