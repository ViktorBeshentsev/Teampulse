import type { FastifyInstance, FastifyReply } from "fastify";
import { ZodError } from "zod";
import { createSubtaskSchema, createTaskSchema, taskPrioritySchema, updateTaskSchema } from "@teampulse/shared";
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
    const query = request.query as {
      boardId?: string;
      priority?: string;
      epicId?: string;
      parentTaskId?: string;
    };
    try {
      const priority = query.priority ? taskPrioritySchema.parse(query.priority) : undefined;
      if (query.boardId) {
        const columns = await boardColumnRepository.listByBoard(query.boardId);
        return await taskRepository.list({
          columnIds: columns.map((column) => column.id),
          priority,
          epicId: query.epicId,
          parentTaskId: query.parentTaskId,
        });
      }
      return await taskRepository.list({ priority, epicId: query.epicId, parentTaskId: query.parentTaskId });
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

  // Resolves a task's Board without the caller already knowing it — used by
  // apps/web's generic /task/:taskId redirect page (e.g. an Epic's linked-task
  // list, a subtask's "belongs to" link) to build the canonical
  // /workspace/:key/board/:name/ticket/:key URL. 404 for a columnless task
  // (an epic) — epics aren't on any board.
  app.get("/tasks/:id/board", async (request, reply) => {
    const { id } = request.params as { id: string };
    const task = await taskRepository.get(id);
    if (!task || !task.columnId) {
      return reply.status(404).send({ error: "Task not found or has no board" });
    }
    const column = await boardColumnRepository.get(task.columnId);
    if (!column) {
      return reply.status(404).send({ error: "Task's column no longer exists" });
    }
    const board = await boardRepository.get(column.boardId);
    if (!board) {
      return reply.status(404).send({ error: "Column's board no longer exists" });
    }
    return board;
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
      const reserved = await workspaceRepository.reserveNextTicketNumber(board.workspaceId);
      if (!reserved) {
        return reply.status(400).send({ error: "Board's workspace no longer exists" });
      }
      const key = `${reserved.workspaceKey}-${reserved.number}`;
      const task = await taskRepository.create({ ...input, workspaceId: board.workspaceId, key });
      return reply.status(201).send(task);
    } catch (error) {
      return handleZodError(error, reply);
    }
  });

  // A subtask is a full Task row linked via parentTaskId — it shares its
  // parent's ticket-key sequence (no distinguishing prefix, unlike an epic's
  // "-E{n}"), and defaults to the parent's own columnId when the caller
  // doesn't supply one, so it starts out visually alongside its parent.
  app.post("/tasks/:id/subtasks", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      const input = createSubtaskSchema.parse(request.body);
      const parent = await taskRepository.get(id);
      if (!parent || parent.isEpic) {
        return reply.status(404).send({ error: "Parent task not found" });
      }
      const columnId = input.columnId ?? parent.columnId;
      if (!columnId) {
        return reply.status(400).send({ error: "columnId is required (parent task has none)" });
      }
      const column = await boardColumnRepository.get(columnId);
      if (!column) {
        return reply.status(400).send({ error: "columnId does not reference an existing column" });
      }
      const reserved = await workspaceRepository.reserveNextTicketNumber(parent.workspaceId);
      if (!reserved) {
        return reply.status(400).send({ error: "Workspace no longer exists" });
      }
      const key = `${reserved.workspaceKey}-${reserved.number}`;
      const subtask = await taskRepository.create({
        ...input,
        columnId,
        workspaceId: parent.workspaceId,
        key,
        parentTaskId: parent.id,
      });
      return reply.status(201).send(subtask);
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
