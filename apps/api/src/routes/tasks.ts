import type { FastifyInstance, FastifyReply } from "fastify";
import { ZodError } from "zod";
import { createTaskSchema, taskPrioritySchema, updateTaskSchema } from "@teampulse/shared";
import { requireAuth } from "../auth/require-auth.js";
import type { BoardColumnRepository } from "../repositories/board-column-repository.js";
import type { BoardRepository } from "../repositories/board-repository.js";
import type { TaskRepository } from "../repositories/task-repository.js";
import type { WorkspaceRepository } from "../repositories/workspace-repository.js";

export interface TaskRouteDependencies {
  taskRepository: TaskRepository;
  boardColumnRepository: BoardColumnRepository;
  boardRepository: BoardRepository;
  workspaceRepository: WorkspaceRepository;
}

export async function taskRoutes(app: FastifyInstance, deps: TaskRouteDependencies) {
  const { taskRepository, boardColumnRepository, boardRepository, workspaceRepository } = deps;

  app.get("/tasks", async (request, reply) => {
    const query = request.query as { boardId?: string; priority?: string };
    try {
      const priority = query.priority ? taskPrioritySchema.parse(query.priority) : undefined;
      if (query.boardId) {
        const columns = await boardColumnRepository.listByBoard(query.boardId);
        return await taskRepository.list({ columnIds: columns.map((column) => column.id), priority });
      }
      return await taskRepository.list({ priority });
    } catch (error) {
      return handleZodError(error, reply);
    }
  });

  app.get("/tasks/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const task = await taskRepository.get(id);
    if (!task) {
      return reply.status(404).send({ error: "Task not found" });
    }
    return task;
  });

  app.get("/tasks/key/:key", async (request, reply) => {
    const { key } = request.params as { key: string };
    const task = await taskRepository.findByKey(key);
    if (!task) {
      return reply.status(404).send({ error: "Task not found" });
    }
    return task;
  });

  app.post("/tasks", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const input = createTaskSchema.parse(request.body);
      const column = await boardColumnRepository.get(input.columnId);
      if (!column) {
        return reply.status(400).send({ error: "columnId does not reference an existing column" });
      }
      const board = await boardRepository.get(column.boardId);
      if (!board) {
        return reply.status(400).send({ error: "Column's board no longer exists" });
      }
      const key = await workspaceRepository.generateNextTicketKey(board.workspaceId);
      if (!key) {
        return reply.status(400).send({ error: "Board's workspace no longer exists" });
      }
      const task = await taskRepository.create({ ...input, workspaceId: board.workspaceId, key });
      return reply.status(201).send(task);
    } catch (error) {
      return handleZodError(error, reply);
    }
  });

  app.patch("/tasks/:id", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      const input = updateTaskSchema.parse(request.body);
      if (input.columnId !== undefined) {
        const column = await boardColumnRepository.get(input.columnId);
        if (!column) {
          return reply.status(400).send({ error: "columnId does not reference an existing column" });
        }
      }
      const task = await taskRepository.update(id, input);
      if (!task) {
        return reply.status(404).send({ error: "Task not found" });
      }
      return task;
    } catch (error) {
      return handleZodError(error, reply);
    }
  });

  app.delete("/tasks/:id", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const removed = await taskRepository.remove(id);
    if (!removed) {
      return reply.status(404).send({ error: "Task not found" });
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
