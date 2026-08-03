import Fastify from "fastify";
import { createPool } from "./db/pool.js";
import { runMigrations } from "./db/schema.js";
import { PostgresTaskRepository } from "./repositories/postgres-task-repository.js";
import { taskRoutes } from "./routes/tasks.js";

const app = Fastify();
const pool = createPool();
await runMigrations(pool);
const taskRepository = new PostgresTaskRepository(pool);

app.get("/health", async () => {
  return { status: "ok" };
});

await taskRoutes(app, taskRepository);

app.listen({ port: 3001, host: "0.0.0.0" }, (err, address) => {
  if (err) {
    app.log.error(err);
    process.exit(1);
  }
  console.log(`API listening at ${address}`);
});
