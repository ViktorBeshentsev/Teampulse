import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { requireAuth } from "../auth/require-auth.js";
import type { UploadConfig } from "../uploads/config.js";

const ALLOWED_MIME_EXTENSIONS: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/gif": ".gif",
  "image/webp": ".webp",
};

export async function uploadRoutes(app: FastifyInstance, config: UploadConfig) {
  app.post("/uploads", { preHandler: requireAuth }, async (request, reply) => {
    const file = await request.file();
    if (!file) {
      return reply.status(400).send({ error: "No file provided" });
    }

    const extension = ALLOWED_MIME_EXTENSIONS[file.mimetype];
    if (!extension) {
      return reply.status(400).send({ error: "Unsupported file type" });
    }

    let buffer: Buffer;
    try {
      buffer = await file.toBuffer();
    } catch (error) {
      if (error instanceof Error && (error as { code?: string }).code === "FST_REQ_FILE_TOO_LARGE") {
        return reply.status(400).send({ error: "File too large" });
      }
      throw error;
    }

    const filename = `${randomUUID()}${extension}`;
    await mkdir(config.dir, { recursive: true });
    await writeFile(path.join(config.dir, filename), buffer);

    return reply.status(201).send({ url: `/uploads/${filename}` });
  });
}
