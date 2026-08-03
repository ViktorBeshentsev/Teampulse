import Fastify from "fastify";
import { InMemoryTaskRepository } from "./repositories/task-repository.js";
import { taskRoutes } from "./routes/tasks.js";

const app = Fastify();
const taskRepository = new InMemoryTaskRepository();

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
