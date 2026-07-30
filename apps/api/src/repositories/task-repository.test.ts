import { describe, expect, it } from "vitest";
import { InMemoryTaskRepository } from "./task-repository.js";

describe("InMemoryTaskRepository", () => {
  it("creates a task with defaults and lists it", () => {
    const repo = new InMemoryTaskRepository();
    const task = repo.create({ title: "Write docs" });

    expect(task.status).toBe("todo");
    expect(repo.list()).toEqual([task]);
  });

  it("gets a task by id", () => {
    const repo = new InMemoryTaskRepository();
    const task = repo.create({ title: "Write docs" });

    expect(repo.get(task.id)).toEqual(task);
    expect(repo.get("missing")).toBeUndefined();
  });

  it("updates a task and bumps updatedAt", () => {
    const repo = new InMemoryTaskRepository();
    const task = repo.create({ title: "Write docs" });

    const updated = repo.update(task.id, { status: "done" });

    expect(updated?.status).toBe("done");
    expect(updated?.title).toBe("Write docs");
  });

  it("returns undefined when updating a missing task", () => {
    const repo = new InMemoryTaskRepository();
    expect(repo.update("missing", { status: "done" })).toBeUndefined();
  });

  it("filters by status", () => {
    const repo = new InMemoryTaskRepository();
    const todo = repo.create({ title: "Todo task" });
    const done = repo.create({ title: "Done task" });
    repo.update(done.id, { status: "done" });

    expect(repo.list("todo")).toEqual([todo]);
    expect(repo.list("done")).toEqual([{ ...done, status: "done", updatedAt: expect.any(String) }]);
  });

  it("removes a task", () => {
    const repo = new InMemoryTaskRepository();
    const task = repo.create({ title: "Write docs" });

    expect(repo.remove(task.id)).toBe(true);
    expect(repo.remove(task.id)).toBe(false);
    expect(repo.list()).toEqual([]);
  });
});
