import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";
import { createNoteSchema, updateNoteSchema } from "@teampulse/shared";
import { requireAuth } from "../auth/require-auth.js";
import { canAccessWorkspace } from "../auth/workspace-access.js";
import type { NoteRepository } from "../repositories/note-repository.js";
import type { TaskRepository } from "../repositories/task-repository.js";
import type { UserRepository } from "../repositories/user-repository.js";
import type { WorkspaceMemberRepository } from "../repositories/workspace-member-repository.js";

export async function noteRoutes(
  app: FastifyInstance,
  repository: NoteRepository,
  taskRepository: TaskRepository,
  userRepository: UserRepository,
  memberRepository: WorkspaceMemberRepository,
) {
  // A standalone note (no taskId) has no workspace to check — open to any
  // authenticated user, same as before. A task-attached note is only
  // accessible if its task's workspace is.
  async function canAccessTaskId(request: FastifyRequest, taskId?: string): Promise<boolean> {
    if (!taskId) {
      return true;
    }
    const task = await taskRepository.get(taskId);
    if (!task) {
      return false;
    }
    return canAccessWorkspace(userRepository, memberRepository, request.user.id, task.workspaceId);
  }

  app.get("/notes", { preHandler: requireAuth }, async (request, reply) => {
    const query = request.query as { taskId?: string };
    if (!(await canAccessTaskId(request, query.taskId))) {
      return reply.status(404).send({ error: "Task not found" });
    }
    return await repository.list(query.taskId);
  });

  app.get("/notes/:id", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const note = await repository.get(id);
    if (!note || !(await canAccessTaskId(request, note.taskId))) {
      return reply.status(404).send({ error: "Note not found" });
    }
    return note;
  });

  app.post("/notes", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const input = createNoteSchema.parse(request.body);
      if (!(await canAccessTaskId(request, input.taskId))) {
        return reply.status(404).send({ error: "Task not found" });
      }
      const note = await repository.create({ ...input, authorId: request.user.id });
      return reply.status(201).send(note);
    } catch (error) {
      return handleZodError(error, reply);
    }
  });

  app.patch("/notes/:id", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      const existing = await repository.get(id);
      if (!existing || !(await canAccessTaskId(request, existing.taskId))) {
        return reply.status(404).send({ error: "Note not found" });
      }
      const input = updateNoteSchema.parse(request.body);
      const note = await repository.update(id, input);
      if (!note) {
        return reply.status(404).send({ error: "Note not found" });
      }
      return note;
    } catch (error) {
      return handleZodError(error, reply);
    }
  });

  app.delete("/notes/:id", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const existing = await repository.get(id);
    if (!existing || !(await canAccessTaskId(request, existing.taskId))) {
      return reply.status(404).send({ error: "Note not found" });
    }
    const removed = await repository.remove(id);
    if (!removed) {
      return reply.status(404).send({ error: "Note not found" });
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
