import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import { loadAuthConfig } from "./auth/config.js";
import { createPool } from "./db/pool.js";
import { runMigrations } from "./db/schema.js";
import { loadGithubConfig, RestGithubClient } from "./github/client.js";
import { PostgresNoteRepository } from "./repositories/postgres-note-repository.js";
import { PostgresTaskRepository } from "./repositories/postgres-task-repository.js";
import { PostgresUserRepository } from "./repositories/postgres-user-repository.js";
import { authRoutes } from "./routes/auth.js";
import { githubRoutes } from "./routes/github.js";
import { noteRoutes } from "./routes/notes.js";
import { taskRoutes } from "./routes/tasks.js";
import { userRoutes } from "./routes/users.js";

const app = Fastify();
const authConfig = loadAuthConfig();
const pool = createPool();
await runMigrations(pool);
const taskRepository = new PostgresTaskRepository(pool);
const userRepository = new PostgresUserRepository(pool);
const noteRepository = new PostgresNoteRepository(pool);
const github = new RestGithubClient(loadGithubConfig());

await app.register(cookie);
await app.register(jwt, {
  secret: authConfig.jwtSecret,
  sign: { expiresIn: authConfig.jwtExpiresIn },
  cookie: { cookieName: "token", signed: false },
});

app.get("/health", async () => {
  return { status: "ok" };
});

await taskRoutes(app, taskRepository);
await userRoutes(app, userRepository);
await githubRoutes(app, taskRepository, github);
await noteRoutes(app, noteRepository);
await authRoutes(app, userRepository);

app.listen({ port: 3001, host: "0.0.0.0" }, (err, address) => {
  if (err) {
    app.log.error(err);
    process.exit(1);
  }
  console.log(`API listening at ${address}`);
});
