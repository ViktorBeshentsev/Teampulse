import { describe, expect, it } from "vitest";
import { InMemoryNoteRepository } from "./note-repository.js";

describe("InMemoryNoteRepository", () => {
  const authorId = "11111111-1111-1111-1111-111111111111";

  it("creates a standalone note and lists it", async () => {
    const repo = new InMemoryNoteRepository();
    const note = await repo.create({ authorId, body: "hello" });

    expect(note.taskId).toBeUndefined();
    expect(await repo.list()).toEqual([note]);
  });

  it("creates a note attached to a task", async () => {
    const repo = new InMemoryNoteRepository();
    const taskId = "22222222-2222-2222-2222-222222222222";
    const note = await repo.create({ taskId, authorId, body: "hello" });

    expect(note.taskId).toBe(taskId);
  });

  it("gets a note by id", async () => {
    const repo = new InMemoryNoteRepository();
    const note = await repo.create({ authorId, body: "hello" });

    expect(await repo.get(note.id)).toEqual(note);
    expect(await repo.get("missing")).toBeUndefined();
  });

  it("filters by taskId", async () => {
    const repo = new InMemoryNoteRepository();
    const taskId = "22222222-2222-2222-2222-222222222222";
    const attached = await repo.create({ taskId, authorId, body: "attached" });
    await repo.create({ authorId, body: "standalone" });

    expect(await repo.list(taskId)).toEqual([attached]);
  });

  it("updates a note's body and bumps updatedAt", async () => {
    const repo = new InMemoryNoteRepository();
    const note = await repo.create({ authorId, body: "hello" });

    const updated = await repo.update(note.id, { body: "updated" });

    expect(updated?.body).toBe("updated");
    expect(updated?.authorId).toBe(authorId);
  });

  it("returns undefined when updating a missing note", async () => {
    const repo = new InMemoryNoteRepository();
    expect(await repo.update("missing", { body: "updated" })).toBeUndefined();
  });

  it("removes a note", async () => {
    const repo = new InMemoryNoteRepository();
    const note = await repo.create({ authorId, body: "hello" });

    expect(await repo.remove(note.id)).toBe(true);
    expect(await repo.remove(note.id)).toBe(false);
    expect(await repo.list()).toEqual([]);
  });
});
