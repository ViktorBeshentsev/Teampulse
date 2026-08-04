import { describe, expect, it } from "vitest";
import { InMemoryTaskRepository } from "./task-repository.js";

describe("InMemoryTaskRepository", () => {
  it("creates a task with defaults and lists it", async () => {
    const repo = new InMemoryTaskRepository();
    const task = await repo.create({ title: "Write docs" });

    expect(task.status).toBe("todo");
    expect(task.priority).toBe("medium");
    expect(await repo.list()).toEqual([task]);
  });

  it("gets a task by id", async () => {
    const repo = new InMemoryTaskRepository();
    const task = await repo.create({ title: "Write docs" });

    expect(await repo.get(task.id)).toEqual(task);
    expect(await repo.get("missing")).toBeUndefined();
  });

  it("creates a task with an assignee", async () => {
    const repo = new InMemoryTaskRepository();
    const assigneeId = "11111111-1111-1111-1111-111111111111";
    const task = await repo.create({ title: "Write docs", assigneeId });

    expect(task.assigneeId).toBe(assigneeId);
  });

  it("links a github issue to a task", async () => {
    const repo = new InMemoryTaskRepository();
    const task = await repo.create({ title: "Write docs" });

    const linked = await repo.linkGithubIssue(task.id, { number: 42, url: "https://github.com/o/r/issues/42" });

    expect(linked?.githubIssueNumber).toBe(42);
    expect(linked?.githubIssueUrl).toBe("https://github.com/o/r/issues/42");
  });

  it("returns undefined when linking a github issue to a missing task", async () => {
    const repo = new InMemoryTaskRepository();
    expect(await repo.linkGithubIssue("missing", { number: 1, url: "x" })).toBeUndefined();
  });

  it("creates a task with an explicit priority", async () => {
    const repo = new InMemoryTaskRepository();
    const task = await repo.create({ title: "Write docs", priority: "urgent" });

    expect(task.priority).toBe("urgent");
  });

  it("updates a task and bumps updatedAt", async () => {
    const repo = new InMemoryTaskRepository();
    const task = await repo.create({ title: "Write docs" });

    const updated = await repo.update(task.id, { status: "done" });

    expect(updated?.status).toBe("done");
    expect(updated?.title).toBe("Write docs");
  });

  it("returns undefined when updating a missing task", async () => {
    const repo = new InMemoryTaskRepository();
    expect(await repo.update("missing", { status: "done" })).toBeUndefined();
  });

  it("filters by status", async () => {
    const repo = new InMemoryTaskRepository();
    const todo = await repo.create({ title: "Todo task" });
    const done = await repo.create({ title: "Done task" });
    await repo.update(done.id, { status: "done" });

    expect(await repo.list("todo")).toEqual([todo]);
    expect(await repo.list("done")).toEqual([{ ...done, status: "done", updatedAt: expect.any(String) }]);
  });

  it("filters by priority", async () => {
    const repo = new InMemoryTaskRepository();
    const low = await repo.create({ title: "Low task", priority: "low" });
    await repo.create({ title: "Urgent task", priority: "urgent" });

    expect(await repo.list(undefined, "low")).toEqual([low]);
  });

  it("filters by status and priority together", async () => {
    const repo = new InMemoryTaskRepository();
    const match = await repo.create({ title: "Match", priority: "high" });
    await repo.create({ title: "Wrong priority", priority: "low" });

    expect(await repo.list("todo", "high")).toEqual([match]);
  });

  it("removes a task", async () => {
    const repo = new InMemoryTaskRepository();
    const task = await repo.create({ title: "Write docs" });

    expect(await repo.remove(task.id)).toBe(true);
    expect(await repo.remove(task.id)).toBe(false);
    expect(await repo.list()).toEqual([]);
  });
});
