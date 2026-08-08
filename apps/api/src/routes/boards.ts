import type { FastifyInstance, FastifyReply } from "fastify";
import { ZodError } from "zod";
import { createBoardSchema, updateBoardSchema } from "@teampulse/shared";
import { requireAuth } from "../auth/require-auth.js";
import { requireRole } from "../auth/require-role.js";
import { canAccessWorkspace } from "../auth/workspace-access.js";
import type { BoardColumnRepository } from "../repositories/board-column-repository.js";
import type { BoardRepository } from "../repositories/board-repository.js";
import type { UserRepository } from "../repositories/user-repository.js";
import type { WorkspaceMemberRepository } from "../repositories/workspace-member-repository.js";
import { createBoardWithDefaultColumns } from "../services/board-provisioning.js";

export async function boardRoutes(
  app: FastifyInstance,
  repository: BoardRepository,
  boardColumnRepository: BoardColumnRepository,
  userRepository: UserRepository,
  memberRepository: WorkspaceMemberRepository,
) {
  app.get("/workspaces/:workspaceId/boards", { preHandler: requireAuth }, async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    if (!(await canAccessWorkspace(userRepository, memberRepository, request.user.id, workspaceId))) {
      return reply.status(404).send({ error: "Workspace not found" });
    }
    return await repository.listByWorkspace(workspaceId);
  });

  app.get("/boards/:id", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const board = await repository.get(id);
    if (!board || !(await canAccessWorkspace(userRepository, memberRepository, request.user.id, board.workspaceId))) {
      return reply.status(404).send({ error: "Board not found" });
    }
    return board;
  });

  const canManage = { preHandler: [requireAuth, requireRole(userRepository, "admin", "moderator")] };

  app.post("/workspaces/:workspaceId/boards", canManage, async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    if (!(await canAccessWorkspace(userRepository, memberRepository, request.user.id, workspaceId))) {
      return reply.status(404).send({ error: "Workspace not found" });
    }
    try {
      const input = createBoardSchema.parse(request.body);
      const board = await createBoardWithDefaultColumns(
        { boardRepository: repository, boardColumnRepository },
        workspaceId,
        input,
      );
      return reply.status(201).send(board);
    } catch (error) {
      return handleZodError(error, reply);
    }
  });

  app.patch("/boards/:id", canManage, async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      const input = updateBoardSchema.parse(request.body);
      const existing = await repository.get(id);
      if (
        !existing ||
        !(await canAccessWorkspace(userRepository, memberRepository, request.user.id, existing.workspaceId))
      ) {
        return reply.status(404).send({ error: "Board not found" });
      }
      // A sprint board's name IS its code — the sidebar tree and
      // useResolvedBoard's URL resolution both depend on board.name staying
      // exactly equal to the paired sprints row's code forever.
      if (existing.type === "sprint") {
        return reply.status(409).send({ error: "Sprint boards cannot be renamed or repositioned directly" });
      }
      const board = await repository.update(id, input);
      if (!board) {
        return reply.status(404).send({ error: "Board not found" });
      }
      return board;
    } catch (error) {
      return handleZodError(error, reply);
    }
  });

  app.delete("/boards/:id", canManage, async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await repository.get(id);
    if (
      !existing ||
      !(await canAccessWorkspace(userRepository, memberRepository, request.user.id, existing.workspaceId))
    ) {
      return reply.status(404).send({ error: "Board not found" });
    }
    if (existing.type === "sprint") {
      return reply.status(409).send({ error: "Sprint boards cannot be deleted" });
    }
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
