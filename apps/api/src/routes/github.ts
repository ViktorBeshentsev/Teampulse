import type { FastifyInstance } from "fastify";
import { requireAuth } from "../auth/require-auth.js";
import type { GithubClient } from "../github/client.js";
import type { TaskRepository } from "../repositories/task-repository.js";

export async function githubRoutes(app: FastifyInstance, repository: TaskRepository, github: GithubClient) {
  app.post("/tasks/:id/github-issue", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const task = await repository.get(id);
    if (!task) {
      return reply.status(404).send({ error: "Task not found" });
    }
    if (task.githubIssueNumber) {
      return reply.status(409).send({ error: "Task is already linked to a GitHub issue" });
    }

    const issue = await github.createIssue({ title: task.title, body: task.description });
    const updated = await repository.linkGithubIssue(id, issue);
    return reply.status(201).send(updated);
  });

  app.get("/tasks/:id/github-pr", async (request, reply) => {
    const { id } = request.params as { id: string };
    const task = await repository.get(id);
    if (!task) {
      return reply.status(404).send({ error: "Task not found" });
    }
    if (!task.githubIssueNumber) {
      return reply.status(404).send({ error: "Task has no linked GitHub issue" });
    }

    return await github.findLinkedPullRequest(task.githubIssueNumber);
  });
}
