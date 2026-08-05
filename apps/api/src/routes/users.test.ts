import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import type { UserRepository } from "../repositories/user-repository.js";
import { userRoutes } from "./users.js";

describe("user routes", () => {
  it("lists users from the repository", async () => {
    const users = [{ id: "1", name: "Alice", email: "alice@example.com" }];
    const repository: UserRepository = {
      list: async () => users,
      get: async () => undefined,
      findByEmail: async () => undefined,
      create: async (input) => ({ id: "new", name: input.name, email: input.email }),
    };
    const app = Fastify();
    await userRoutes(app, repository);

    const res = await app.inject({ method: "GET", url: "/users" });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual(users);
  });
});
