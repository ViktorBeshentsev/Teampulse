import type { FastifyInstance } from "fastify";
import type { UserRepository } from "../repositories/user-repository.js";

export async function userRoutes(app: FastifyInstance, repository: UserRepository) {
  app.get("/users", async () => {
    return await repository.list();
  });
}
