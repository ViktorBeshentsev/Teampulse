import type { FastifyInstance, FastifyReply } from "fastify";
import { ZodError } from "zod";
import { generateSprintPeriodSchema, updateSprintStatusSchema } from "@teampulse/shared";
import { requireAuth } from "../auth/require-auth.js";
import { requireRole } from "../auth/require-role.js";
import { canAccessWorkspace } from "../auth/workspace-access.js";
import type { BoardColumnRepository } from "../repositories/board-column-repository.js";
import type { BoardRepository } from "../repositories/board-repository.js";
import { DuplicateActiveSprintError } from "../repositories/sprint-repository.js";
import type { SprintRepository } from "../repositories/sprint-repository.js";
import type { UserRepository } from "../repositories/user-repository.js";
import type { WorkspaceMemberRepository } from "../repositories/workspace-member-repository.js";
import {
  ensureSprintsUpToDate,
  generateNextQuarter,
  generateNextYear,
  PreviousYearIncompleteError,
} from "../services/sprint-service.js";

export interface SprintRouteDependencies {
  sprintRepository: SprintRepository;
  boardRepository: BoardRepository;
  boardColumnRepository: BoardColumnRepository;
  userRepository: UserRepository;
  memberRepository: WorkspaceMemberRepository;
}

export async function sprintRoutes(app: FastifyInstance, deps: SprintRouteDependencies) {
  const { sprintRepository, boardRepository, boardColumnRepository, userRepository, memberRepository } = deps;
  const canManage = { preHandler: [requireAuth, requireRole(userRepository, "admin", "moderator")] };

  app.get("/workspaces/:workspaceId/sprints", { preHandler: requireAuth }, async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    if (!(await canAccessWorkspace(userRepository, memberRepository, request.user.id, workspaceId))) {
      return reply.status(404).send({ error: "Workspace not found" });
    }
    await ensureSprintsUpToDate({ boardRepository, boardColumnRepository, sprintRepository }, workspaceId, new Date());
    return await sprintRepository.listByWorkspace(workspaceId);
  });

  // Explicitly extends generation beyond the current+next-quarter invariant
  // ensureSprintsUpToDate maintains on its own — the "+ Add quarter"/
  // "+ Add year" actions on the workspace overview page.
  app.post("/workspaces/:workspaceId/sprints/quarters", canManage, async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    if (!(await canAccessWorkspace(userRepository, memberRepository, request.user.id, workspaceId))) {
      return reply.status(404).send({ error: "Workspace not found" });
    }
    try {
      const input = generateSprintPeriodSchema.parse(request.body);
      const deps = { boardRepository, boardColumnRepository, sprintRepository };
      if (input.unit === "year") {
        await generateNextYear(deps, workspaceId, new Date());
      } else {
        await generateNextQuarter(deps, workspaceId, new Date());
      }
      return await sprintRepository.listByWorkspace(workspaceId);
    } catch (error) {
      if (error instanceof PreviousYearIncompleteError) {
        return reply.status(409).send({ error: error.message });
      }
      return handleZodError(error, reply);
    }
  });

  app.get("/boards/:boardId/sprint", { preHandler: requireAuth }, async (request, reply) => {
    const { boardId } = request.params as { boardId: string };
    const board = await boardRepository.get(boardId);
    if (!board || !(await canAccessWorkspace(userRepository, memberRepository, request.user.id, board.workspaceId))) {
      return reply.status(404).send({ error: "Board not found" });
    }
    const sprint = await sprintRepository.getByBoardId(boardId);
    if (!sprint) {
      return reply.status(404).send({ error: "This board has no sprint" });
    }
    return sprint;
  });

  app.patch("/sprints/:id", canManage, async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      const input = updateSprintStatusSchema.parse(request.body);
      const sprint = await sprintRepository.get(id);
      if (
        !sprint ||
        !(await canAccessWorkspace(userRepository, memberRepository, request.user.id, sprint.workspaceId))
      ) {
        return reply.status(404).send({ error: "Sprint not found" });
      }
      if (input.status === "active") {
        if (sprint.status !== "planned") {
          return reply.status(409).send({ error: `Cannot start a sprint that is already ${sprint.status}` });
        }
        const siblings = await sprintRepository.listByWorkspace(sprint.workspaceId);
        const alreadyActive = siblings.find((s) => s.status === "active");
        if (alreadyActive) {
          return reply
            .status(409)
            .send({ error: `Sprint ${alreadyActive.code} is already active in this workspace` });
        }
      } else if (input.status === "completed" && sprint.status !== "active") {
        return reply.status(409).send({ error: `Cannot finish a sprint that is ${sprint.status}, not active` });
      }
      const updated = await sprintRepository.updateStatus(id, input.status);
      return updated;
    } catch (error) {
      // Race-condition backstop — the pre-check above catches the common
      // case with a nicer message; this is what fires if two PATCHes
      // actually raced past it (see the partial unique index in schema.ts).
      if (error instanceof DuplicateActiveSprintError) {
        return reply.status(409).send({ error: "Another sprint in this workspace is already active" });
      }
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
