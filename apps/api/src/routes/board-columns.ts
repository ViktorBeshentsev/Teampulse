import type { FastifyInstance, FastifyReply } from "fastify";
import { ZodError } from "zod";
import { createBoardColumnSchema, updateBoardColumnSchema } from "@teampulse/shared";
import { requireAuth } from "../auth/require-auth.js";
import type { BoardColumnRepository } from "../repositories/board-column-repository.js";
import type { TaskRepository } from "../repositories/task-repository.js";

export async function boardColumnRoutes(
  app: FastifyInstance,
  repository: BoardColumnRepository,
  taskRepository: TaskRepository,
) {
  app.get("/boards/:boardId/columns", async (request) => {
    const { boardId } = request.params as { boardId: string };
    return await repository.listByBoard(boardId);
  });

  app.post("/boards/:boardId/columns", { preHandler: requireAuth }, async (request, reply) => {
    const { boardId } = request.params as { boardId: string };
    try {
      const input = createBoardColumnSchema.parse(request.body);
      const column = await repository.create(boardId, input);
      return reply.status(201).send(column);
    } catch (error) {
      return handleZodError(error, reply);
    }
  });

  app.patch("/board-columns/:id", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      const input = updateBoardColumnSchema.parse(request.body);
      const column = await repository.update(id, input);
      if (!column) {
        return reply.status(404).send({ error: "Column not found" });
      }
      return column;
    } catch (error) {
      return handleZodError(error, reply);
    }
  });

  app.delete("/board-columns/:id", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const tasksInColumn = await taskRepository.list({ columnId: id });
    if (tasksInColumn.length > 0) {
      return reply.status(409).send({ error: "Move or delete the tasks in this column first" });
    }
    const removed = await repository.remove(id);
    if (!removed) {
      return reply.status(404).send({ error: "Column not found" });
    }
    return reply.status(204).send();
  });
}

function handleZodError(error: unknown, reply: FastifyReply) {
  if (error instanceof ZodError) {
    return reply.status(400).send({ error: error.flatten() });
  }
  throw error;
}
