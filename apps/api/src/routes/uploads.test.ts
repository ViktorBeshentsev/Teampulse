import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import multipart from "@fastify/multipart";
import Fastify from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { uploadRoutes } from "./uploads.js";

const authenticatedUserId = "11111111-1111-1111-1111-111111111111";

async function buildApp(dir: string, fileSizeLimit = 5 * 1024 * 1024) {
  const app = Fastify();
  await app.register(cookie);
  await app.register(jwt, { secret: "test-secret", cookie: { cookieName: "token", signed: false } });
  await app.register(multipart, { limits: { fileSize: fileSizeLimit } });
  await uploadRoutes(app, { dir });
  return app;
}

function authCookies(app: Awaited<ReturnType<typeof buildApp>>) {
  return { token: app.jwt.sign({ sub: authenticatedUserId }) };
}

function multipartPayload(mimetype: string, content: Buffer, filename = "image") {
  const boundary = `----boundary${randomUUID()}`;
  const body = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${mimetype}\r\n\r\n`,
    ),
    content,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  return { body, contentType: `multipart/form-data; boundary=${boundary}` };
}

describe("upload routes", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "teampulse-uploads-"));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("returns 401 when uploading without authentication", async () => {
    const app = await buildApp(dir);
    const { body, contentType } = multipartPayload("image/png", Buffer.from("fake-png"));

    const res = await app.inject({
      method: "POST",
      url: "/uploads",
      headers: { "content-type": contentType },
      payload: body,
    });

    expect(res.statusCode).toBe(401);
  });

  it("rejects a disallowed mime type", async () => {
    const app = await buildApp(dir);
    const { body, contentType } = multipartPayload("application/pdf", Buffer.from("fake-pdf"));

    const res = await app.inject({
      method: "POST",
      url: "/uploads",
      headers: { "content-type": contentType },
      cookies: authCookies(app),
      payload: body,
    });

    expect(res.statusCode).toBe(400);
    expect(await readdir(dir)).toHaveLength(0);
  });

  it("rejects a file larger than the configured size limit", async () => {
    const app = await buildApp(dir, 10);
    const { body, contentType } = multipartPayload("image/png", Buffer.alloc(1024, 1));

    const res = await app.inject({
      method: "POST",
      url: "/uploads",
      headers: { "content-type": contentType },
      cookies: authCookies(app),
      payload: body,
    });

    expect(res.statusCode).toBe(400);
  });

  it("stores a valid image and returns its url", async () => {
    const app = await buildApp(dir);
    const { body, contentType } = multipartPayload("image/png", Buffer.from("fake-png-bytes"));

    const res = await app.inject({
      method: "POST",
      url: "/uploads",
      headers: { "content-type": contentType },
      cookies: authCookies(app),
      payload: body,
    });

    expect(res.statusCode).toBe(201);
    const { url } = res.json();
    expect(url).toMatch(/^\/uploads\/[0-9a-f-]+\.png$/);

    const savedFilename = path.basename(url);
    expect(existsSync(path.join(dir, savedFilename))).toBe(true);
  });
});
