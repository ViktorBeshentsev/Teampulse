import type { FastifyInstance, FastifyReply } from "fastify";
import { ZodError } from "zod";
import { createBoardSchema, updateBoardSchema } from "@teampulse/shared";
import { requireAuth } from "../auth/require-auth.js";
import type { BoardColumnRepository } from "../repositories/board-column-repository.js";
import type { BoardRepository } from "../repositories/board-repository.js";

// Every board needs at least one column so tasks.column_id stays satisfiable
// the moment it's created — a Kanban board gets the same 4 default statuses
// as the auto-created "Main" board (routes/workspaces.ts), a Backlog board
// gets a single implicit column that never surfaces in the UI.
const DEFAULT_KANBAN_COLUMN_LABELS = ["Todo", "In Progress", "Review", "Done"];
const DEFAULT_BACKLOG_COLUMN_LABELS = ["Backlog"];

export async function boardRoutes(
  app: FastifyInstance,
  repository: BoardRepository,
  boardColumnRepository: BoardColumnRepository,
) {
  app.get("/workspaces/:workspaceId/boards", async (request) => {
    const { workspaceId } = request.params as { workspaceId: string };
    return await repository.listByWorkspace(workspaceId);
  });

  app.get("/boards/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const board = await repository.get(id);
    if (!board) {
      return reply.status(404).send({ error: "Board not found" });
    }
    return board;
  });

  app.post("/workspaces/:workspaceId/boards", { preHandler: requireAuth }, async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    try {
      const input = createBoardSchema.parse(request.body);
      const board = await repository.create(workspaceId, input);
      const columnLabels = board.type === "backlog" ? DEFAULT_BACKLOG_COLUMN_LABELS : DEFAULT_KANBAN_COLUMN_LABELS;
      for (const label of columnLabels) {
        await boardColumnRepository.create(board.id, { label });
      }
      return reply.status(201).send(board);
    } catch (error) {
      return handleZodError(error, reply);
    }
  });

  app.patch("/boards/:id", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      const input = updateBoardSchema.parse(request.body);
      const board = await repository.update(id, input);
      if (!board) {
        return reply.status(404).send({ error: "Board not found" });
      }
      return board;
    } catch (error) {
      return handleZodError(error, reply);
    }
  });

  app.delete("/boards/:id", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const removed = await repository.remove(id);
    if (!removed) {
      return reply.status(404).send({ error: "Board not found" });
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
