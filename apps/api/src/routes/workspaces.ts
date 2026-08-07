import type { FastifyInstance, FastifyReply } from "fastify";
import { ZodError } from "zod";
import { createWorkspaceSchema, updateWorkspaceSchema } from "@teampulse/shared";
import { requireAuth } from "../auth/require-auth.js";
import type { BoardColumnRepository } from "../repositories/board-column-repository.js";
import type { BoardRepository } from "../repositories/board-repository.js";
import type { SprintRepository } from "../repositories/sprint-repository.js";
import type { TaskRepository } from "../repositories/task-repository.js";
import { DuplicateWorkspaceKeyError } from "../repositories/workspace-repository.js";
import type { WorkspaceRepository } from "../repositories/workspace-repository.js";
import { createBoardWithDefaultColumns } from "../services/board-provisioning.js";
import { seedCurrentQuarterSprints } from "../services/sprint-service.js";

// A brand-new workspace needs somewhere for its owner to land immediately —
// mirrors the "Default"/"Main"/4-column seed the startup migration creates
// for pre-existing data (apps/api/src/db/schema.ts).
const DEFAULT_BOARD_NAME = "Main";
const DEFAULT_BACKLOG_BOARD_NAME = "Backlog";

export async function workspaceRoutes(
  app: FastifyInstance,
  repository: WorkspaceRepository,
  taskRepository: TaskRepository,
  boardRepository: BoardRepository,
  boardColumnRepository: BoardColumnRepository,
  sprintRepository: SprintRepository,
) {
  app.get("/workspaces", async () => {
    return await repository.list();
  });

  app.get("/workspaces/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const workspace = await repository.get(id);
    if (!workspace) {
      return reply.status(404).send({ error: "Workspace not found" });
    }
    return workspace;
  });

  app.post("/workspaces", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const input = createWorkspaceSchema.parse(request.body);
      const workspace = await repository.create(input);
      const deps = { boardRepository, boardColumnRepository };
      await createBoardWithDefaultColumns(deps, workspace.id, { name: DEFAULT_BOARD_NAME });
      await createBoardWithDefaultColumns(deps, workspace.id, {
        name: DEFAULT_BACKLOG_BOARD_NAME,
        type: "backlog",
      });
      await seedCurrentQuarterSprints({ ...deps, sprintRepository }, workspace.id, new Date());
      return reply.status(201).send(workspace);
    } catch (error) {
      if (error instanceof DuplicateWorkspaceKeyError) {
        return reply.status(409).send({ error: error.message });
      }
      return handleZodError(error, reply);
    }
  });

  app.patch("/workspaces/:id", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      const input = updateWorkspaceSchema.parse(request.body);
      if (input.key !== undefined) {
        const existingTasks = await taskRepository.list({ workspaceId: id });
        if (existingTasks.length > 0) {
          return reply
            .status(409)
            .send({ error: "Cannot change the key of a workspace that already has tickets" });
        }
      }
      const workspace = await repository.update(id, input);
      if (!workspace) {
        return reply.status(404).send({ error: "Workspace not found" });
      }
      return workspace;
    } catch (error) {
      if (error instanceof DuplicateWorkspaceKeyError) {
        return reply.status(409).send({ error: error.message });
      }
      return handleZodError(error, reply);
    }
  });

  app.delete("/workspaces/:id", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const removed = await repository.remove(id);
    if (!removed) {
      return reply.status(404).send({ error: "Workspace not found" });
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
