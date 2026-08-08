import type { FastifyInstance, FastifyReply } from "fastify";
import { ZodError } from "zod";
import { loginSchema, registerSchema, updateProfileSchema } from "@teampulse/shared";
import { hashPassword, verifyPassword } from "../auth/password.js";
import { requireAuth } from "../auth/require-auth.js";
import { DuplicateEmailError, toPublicUser } from "../repositories/user-repository.js";
import type { UserRepository } from "../repositories/user-repository.js";

const COOKIE_NAME = "token";
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days, matching the JWT's default expiry.

export async function authRoutes(app: FastifyInstance, repository: UserRepository) {
  app.post("/auth/register", async (request, reply) => {
    try {
      const input = registerSchema.parse(request.body);
      const passwordHash = await hashPassword(input.password);
      const user = await repository.create({ name: input.name, email: input.email, passwordHash });
      setAuthCookie(app, reply, user.id);
      return reply.status(201).send(user);
    } catch (error) {
      if (error instanceof DuplicateEmailError) {
        return reply.status(409).send({ error: "Email already registered" });
      }
      return handleZodError(error, reply);
    }
  });

  app.post("/auth/login", async (request, reply) => {
    try {
      const input = loginSchema.parse(request.body);
      const user = await repository.findByEmail(input.email);
      const valid = user?.passwordHash ? await verifyPassword(input.password, user.passwordHash) : false;
      if (!user || !valid) {
        return reply.status(401).send({ error: "Invalid email or password" });
      }
      setAuthCookie(app, reply, user.id);
      return reply.status(200).send(toPublicUser(user));
    } catch (error) {
      return handleZodError(error, reply);
    }
  });

  app.post("/auth/logout", async (_request, reply) => {
    reply.clearCookie(COOKIE_NAME, { path: "/" });
    return reply.status(204).send();
  });

  app.get("/auth/me", { preHandler: requireAuth }, async (request, reply) => {
    const user = await repository.get(request.user.id);
    if (!user) {
      return reply.status(401).send({ error: "Unauthorized" });
    }
    return reply.status(200).send(user);
  });

  // Always updates the *authenticated caller's* own record — request.user.id
  // is derived from the verified JWT, never a body/param-supplied target,
  // same rule notes.ts's authorId follows.
  app.patch("/auth/me", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const input = updateProfileSchema.parse(request.body);
      const user = await repository.update(request.user.id, input);
      if (!user) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      return reply.status(200).send(user);
    } catch (error) {
      return handleZodError(error, reply);
    }
  });
}

function setAuthCookie(app: FastifyInstance, reply: FastifyReply, userId: string): void {
  const token = app.jwt.sign({ sub: userId });
  reply.setCookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE_SECONDS,
  });
}

function handleZodError(error: unknown, reply: FastifyReply) {
  if (error instanceof ZodError) {
    return reply.status(400).send({ error: error.flatten() });
  }
  throw error;
}
