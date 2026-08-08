import type { FastifyInstance, FastifyReply } from "fastify";
import { ZodError } from "zod";
import { updateUserRoleSchema } from "@teampulse/shared";
import { requireAuth } from "../auth/require-auth.js";
import { requireRole } from "../auth/require-role.js";
import type { UserRepository } from "../repositories/user-repository.js";

export async function userRoutes(app: FastifyInstance, repository: UserRepository) {
  app.get("/users", async () => {
    return await repository.list();
  });

  // Only admins can grant roles — moderators otherwise have full rights
  // (see requireRole usages across the other route files). An admin's own
  // role is locked once granted — this endpoint can never touch a target
  // who is currently an admin, including the caller demoting themselves;
  // promoting a regular/moderator to admin is unaffected.
  app.patch(
    "/users/:id/role",
    { preHandler: [requireAuth, requireRole(repository, "admin")] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      try {
        const input = updateUserRoleSchema.parse(request.body);
        const target = await repository.get(id);
        if (!target) {
          return reply.status(404).send({ error: "User not found" });
        }
        if (target.role === "admin") {
          return reply.status(403).send({ error: "Cannot change another admin's role" });
        }
        const user = await repository.setRole(id, input.role);
        if (!user) {
          return reply.status(404).send({ error: "User not found" });
        }
        return user;
      } catch (error) {
        return handleZodError(error, reply);
      }
    },
  );
}

function handleZodError(error: unknown, reply: FastifyReply) {
  if (error instanceof ZodError) {
    return reply.status(400).send({ error: error.flatten() });
  }
  throw error;
}
