import type { FastifyReply, FastifyRequest } from "fastify";
import type { UserRole } from "@teampulse/shared";
import type { UserRepository } from "../repositories/user-repository.js";

// Always chained after requireAuth (`preHandler: [requireAuth, requireRole(...)]`).
// Looks the caller's *current* role up from the DB on every request rather
// than trusting the JWT (which only ever carries `sub`, see require-auth.ts)
// — a role change takes effect on the very next request, no stale-token
// window until the JWT itself expires.
export function requireRole(userRepository: UserRepository, ...allowed: UserRole[]) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const user = await userRepository.get(request.user.id);
    if (!user || !allowed.includes(user.role)) {
      reply.status(403).send({ error: "Forbidden" });
    }
  };
}
