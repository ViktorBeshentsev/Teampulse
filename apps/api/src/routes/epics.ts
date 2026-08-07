import type { FastifyInstance, FastifyReply } from "fastify";
import { ZodError } from "zod";
import { createEpicSchema } from "@teampulse/shared";
import { requireAuth } from "../auth/require-auth.js";
import type { TaskRepository } from "../repositories/task-repository.js";
import type { WorkspaceRepository } from "../repositories/workspace-repository.js";

// Epics are `tasks` rows with isEpic: true — see packages/shared/src/types.ts.
// They share the workspace's ticket-number counter with regular tasks (so
// numbers never collide) but format their key with an "E" so it stays
// visually distinct: "TP-7" for a task, "TP-E7" for an epic.
export async function epicRoutes(
  app: FastifyInstance,
  taskRepository: TaskRepository,
  workspaceRepository: WorkspaceRepository,
) {
  app.get("/workspaces/:workspaceId/epics", async (request) => {
    const { workspaceId } = request.params as { workspaceId: string };
    return await taskRepository.list({ workspaceId, isEpic: true });
  });

  app.post("/workspaces/:workspaceId/epics", { preHandler: requireAuth }, async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    try {
      const input = createEpicSchema.parse(request.body);
      const reserved = await workspaceRepository.reserveNextTicketNumber(workspaceId);
      if (!reserved) {
        return reply.status(400).send({ error: "Workspace does not exist" });
      }
      const key = `${reserved.workspaceKey}-E${reserved.number}`;
      const epic = await taskRepository.create({
        ...input,
        workspaceId,
        key,
        isEpic: true,
      });
      return reply.status(201).send(epic);
    } catch (error) {
      return handleZodError(error, reply);
    }
  });
}

function handleZodError(error: unknown, reply: FastifyReply) {
  if (error instanceof ZodError) {
    return reply.status(400).send({ error: error.flatten() });
  }
  throw error;
}
