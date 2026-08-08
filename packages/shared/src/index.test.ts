import { describe, expect, it } from "vitest";
import {
  createNoteSchema,
  createTaskSchema,
  TASK_PRIORITIES,
  TASK_STATUSES,
  taskPrioritySchema,
  taskStatusSchema,
  updateNoteSchema,
  updateTaskSchema,
  userSchema,
} from "./index.js";

describe("index barrel exports", () => {
  it("re-exports the task status/priority constants from ./types.js", () => {
    expect(TASK_STATUSES).toEqual(["todo", "in_progress", "review", "done"]);
    expect(TASK_PRIORITIES).toEqual(["low", "medium", "high", "urgent"]);
  });

  it("re-exports the schemas from ./schemas.js", () => {
    const columnId = "33333333-3333-3333-3333-333333333333";
    expect(taskStatusSchema.parse("done")).toBe("done");
    expect(taskPrioritySchema.parse("low")).toBe("low");
    expect(createTaskSchema.parse({ title: "Write docs", columnId })).toEqual({
      title: "Write docs",
      columnId,
    });
    expect(() => updateTaskSchema.parse({})).toThrow();
    expect(
      createNoteSchema.parse({ authorId: "11111111-1111-1111-1111-111111111111", body: "hello" }),
    ).toEqual({ authorId: "11111111-1111-1111-1111-111111111111", body: "hello" });
    expect(updateNoteSchema.parse({ body: "hi" })).toEqual({ body: "hi" });
    expect(
      userSchema.parse({
        id: "11111111-1111-1111-1111-111111111111",
        name: "Alice",
        email: "alice@example.com",
        createdAt: "2026-01-01T00:00:00.000Z",
        role: "regular",
      }),
    ).toEqual({
      id: "11111111-1111-1111-1111-111111111111",
      name: "Alice",
      email: "alice@example.com",
      createdAt: "2026-01-01T00:00:00.000Z",
      role: "regular",
    });
  });
});
