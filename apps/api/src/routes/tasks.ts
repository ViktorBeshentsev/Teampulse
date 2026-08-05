import type { FastifyInstance, FastifyReply } from "fastify";
import { ZodError } from "zod";
import { createTaskSchema, taskPrioritySchema, taskStatusSchema, updateTaskSchema } from "@teampulse/shared";
import { requireAuth } from "../auth/require-auth.js";
import type { TaskRepository } from "../repositories/task-repository.js";

export async function taskRoutes(app: FastifyInstance, repository: TaskRepository) {
  app.get("/tasks", async (request, reply) => {
    const query = request.query as { status?: string; priority?: string };
    try {
      const status = query.status ? taskStatusSchema.parse(query.status) : undefined;
      const priority = query.priority ? taskPrioritySchema.parse(query.priority) : undefined;
      return await repository.list(status, priority);
    } catch (error) {
      return handleZodError(error, reply);
    }
  });

  app.get("/tasks/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const task = await repository.get(id);
    if (!task) {
      return reply.status(404).send({ error: "Task not found" });
    }
    return task;
  });

  app.post("/tasks", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const input = createTaskSchema.parse(request.body);
      const task = await repository.create(input);
      return reply.status(201).send(task);
    } catch (error) {
      return handleZodError(error, reply);
    }
  });

  app.patch("/tasks/:id", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      const input = updateTaskSchema.parse(request.body);
      const task = await repository.update(id, input);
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
    const removed = await repository.remove(id);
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
