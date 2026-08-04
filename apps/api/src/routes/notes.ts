import type { FastifyInstance, FastifyReply } from "fastify";
import { ZodError } from "zod";
import { createNoteSchema, updateNoteSchema } from "@teampulse/shared";
import type { NoteRepository } from "../repositories/note-repository.js";

export async function noteRoutes(app: FastifyInstance, repository: NoteRepository) {
  app.get("/notes", async (request) => {
    const query = request.query as { taskId?: string };
    return await repository.list(query.taskId);
  });

  app.get("/notes/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const note = await repository.get(id);
    if (!note) {
      return reply.status(404).send({ error: "Note not found" });
    }
    return note;
  });

  app.post("/notes", async (request, reply) => {
    try {
      const input = createNoteSchema.parse(request.body);
      const note = await repository.create(input);
      return reply.status(201).send(note);
    } catch (error) {
      return handleZodError(error, reply);
    }
  });

  app.patch("/notes/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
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

  app.delete("/notes/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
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
