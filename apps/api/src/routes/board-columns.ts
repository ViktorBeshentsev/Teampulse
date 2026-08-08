import type { FastifyInstance, FastifyReply } from "fastify";
import { ZodError } from "zod";
import { createBoardColumnSchema, updateBoardColumnSchema } from "@teampulse/shared";
import { requireAuth } from "../auth/require-auth.js";
import { requireRole } from "../auth/require-role.js";
import { canAccessWorkspace } from "../auth/workspace-access.js";
import type { BoardColumnRepository } from "../repositories/board-column-repository.js";
import type { BoardRepository } from "../repositories/board-repository.js";
import type { TaskRepository } from "../repositories/task-repository.js";
import type { UserRepository } from "../repositories/user-repository.js";
import type { WorkspaceMemberRepository } from "../repositories/workspace-member-repository.js";

export async function boardColumnRoutes(
  app: FastifyInstance,
  repository: BoardColumnRepository,
  taskRepository: TaskRepository,
  userRepository: UserRepository,
  boardRepository: BoardRepository,
  memberRepository: WorkspaceMemberRepository,
) {
  const canManage = { preHandler: [requireAuth, requireRole(userRepository, "admin", "moderator")] };

  app.get("/boards/:boardId/columns", { preHandler: requireAuth }, async (request, reply) => {
    const { boardId } = request.params as { boardId: string };
    const board = await boardRepository.get(boardId);
    if (!board || !(await canAccessWorkspace(userRepository, memberRepository, request.user.id, board.workspaceId))) {
      return reply.status(404).send({ error: "Board not found" });
    }
    return await repository.listByBoard(boardId);
  });

  // A column has no workspaceId of its own — resolve it via its board, the
  // same hop GET /boards/:boardId/columns above already makes.
  async function canAccessColumn(userId: string, columnId: string): Promise<boolean> {
    const column = await repository.get(columnId);
    if (!column) {
      return false;
    }
    const board = await boardRepository.get(column.boardId);
    return board !== undefined && (await canAccessWorkspace(userRepository, memberRepository, userId, board.workspaceId));
  }

  app.post("/boards/:boardId/columns", canManage, async (request, reply) => {
    const { boardId } = request.params as { boardId: string };
    const board = await boardRepository.get(boardId);
    if (!board || !(await canAccessWorkspace(userRepository, memberRepository, request.user.id, board.workspaceId))) {
      return reply.status(404).send({ error: "Board not found" });
    }
    try {
      const input = createBoardColumnSchema.parse(request.body);
      const column = await repository.create(boardId, input);
      return reply.status(201).send(column);
    } catch (error) {
      return handleZodError(error, reply);
    }
  });

  app.patch("/board-columns/:id", canManage, async (request, reply) => {
    const { id } = request.params as { id: string };
    if (!(await canAccessColumn(request.user.id, id))) {
      return reply.status(404).send({ error: "Column not found" });
    }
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

  app.delete("/board-columns/:id", canManage, async (request, reply) => {
    const { id } = request.params as { id: string };
    if (!(await canAccessColumn(request.user.id, id))) {
      return reply.status(404).send({ error: "Column not found" });
    }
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
