import { describe, expect, it } from "vitest";
import {
  createNoteSchema,
  createTaskSchema,
  loginSchema,
  registerSchema,
  taskPrioritySchema,
  taskStatusSchema,
  updateNoteSchema,
  updateTaskSchema,
  userSchema,
} from "./schemas.js";

describe("createTaskSchema", () => {
  it("accepts a title-only input", () => {
    const result = createTaskSchema.parse({ title: "Write docs" });
    expect(result).toEqual({ title: "Write docs" });
  });

  it("rejects an empty title", () => {
    expect(() => createTaskSchema.parse({ title: "" })).toThrow();
  });

  it("accepts an assigneeId", () => {
    const assigneeId = "11111111-1111-1111-1111-111111111111";
    const result = createTaskSchema.parse({ title: "Write docs", assigneeId });
    expect(result).toEqual({ title: "Write docs", assigneeId });
  });

  it("rejects a non-uuid assigneeId", () => {
    expect(() => createTaskSchema.parse({ title: "Write docs", assigneeId: "alice" })).toThrow();
  });

  it("accepts a priority", () => {
    const result = createTaskSchema.parse({ title: "Write docs", priority: "high" });
    expect(result).toEqual({ title: "Write docs", priority: "high" });
  });

  it("rejects an invalid priority", () => {
    expect(() => createTaskSchema.parse({ title: "Write docs", priority: "urgent-ish" })).toThrow();
  });
});

describe("updateTaskSchema", () => {
  it("accepts a single field", () => {
    expect(() => updateTaskSchema.parse({ status: "done" })).not.toThrow();
  });

  it("accepts an assigneeId-only patch", () => {
    expect(() => updateTaskSchema.parse({ assigneeId: "11111111-1111-1111-1111-111111111111" })).not.toThrow();
  });

  it("accepts a priority-only patch", () => {
    expect(() => updateTaskSchema.parse({ priority: "urgent" })).not.toThrow();
  });

  it("rejects an empty object", () => {
    expect(() => updateTaskSchema.parse({})).toThrow();
  });
});

describe("taskStatusSchema", () => {
  it("accepts a known status", () => {
    expect(taskStatusSchema.parse("in_progress")).toBe("in_progress");
  });

  it("rejects an unknown status", () => {
    expect(() => taskStatusSchema.parse("archived")).toThrow();
  });
});

describe("taskPrioritySchema", () => {
  it("accepts a known priority", () => {
    expect(taskPrioritySchema.parse("urgent")).toBe("urgent");
  });

  it("rejects an unknown priority", () => {
    expect(() => taskPrioritySchema.parse("critical")).toThrow();
  });
});

describe("createNoteSchema", () => {
  const authorId = "11111111-1111-1111-1111-111111111111";

  it("accepts a standalone note (no taskId)", () => {
    const result = createNoteSchema.parse({ authorId, body: "hello" });
    expect(result).toEqual({ authorId, body: "hello" });
  });

  it("accepts a note attached to a task", () => {
    const taskId = "22222222-2222-2222-2222-222222222222";
    const result = createNoteSchema.parse({ taskId, authorId, body: "hello" });
    expect(result).toEqual({ taskId, authorId, body: "hello" });
  });

  it("accepts a missing authorId (derived server-side once authenticated)", () => {
    const result = createNoteSchema.parse({ body: "hello" });
    expect(result).toEqual({ body: "hello" });
  });

  it("accepts a task-attached note with no authorId", () => {
    const taskId = "22222222-2222-2222-2222-222222222222";
    const result = createNoteSchema.parse({ taskId, body: "hello" });
    expect(result).toEqual({ taskId, body: "hello" });
  });

  it("rejects a non-uuid authorId", () => {
    expect(() => createNoteSchema.parse({ authorId: "alice", body: "hello" })).toThrow();
  });

  it("rejects an empty body", () => {
    expect(() => createNoteSchema.parse({ authorId, body: "" })).toThrow();
  });

  it("rejects a non-uuid taskId", () => {
    expect(() => createNoteSchema.parse({ authorId, taskId: "not-a-task", body: "hello" })).toThrow();
  });
});

describe("userSchema", () => {
  const id = "11111111-1111-1111-1111-111111111111";

  it("accepts a valid user", () => {
    const result = userSchema.parse({ id, name: "Alice", email: "alice@example.com" });
    expect(result).toEqual({ id, name: "Alice", email: "alice@example.com" });
  });

  it("rejects a non-uuid id", () => {
    expect(() => userSchema.parse({ id: "alice", name: "Alice", email: "alice@example.com" })).toThrow();
  });

  it("rejects an empty name", () => {
    expect(() => userSchema.parse({ id, name: "", email: "alice@example.com" })).toThrow();
  });

  it("rejects an invalid email", () => {
    expect(() => userSchema.parse({ id, name: "Alice", email: "not-an-email" })).toThrow();
  });
});

describe("updateNoteSchema", () => {
  it("accepts a body update", () => {
    expect(updateNoteSchema.parse({ body: "updated" })).toEqual({ body: "updated" });
  });

  it("rejects an empty body", () => {
    expect(() => updateNoteSchema.parse({ body: "" })).toThrow();
  });

  it("rejects a missing body", () => {
    expect(() => updateNoteSchema.parse({})).toThrow();
  });
});

describe("registerSchema", () => {
  it("accepts a valid registration", () => {
    const result = registerSchema.parse({
      name: "Alice",
      email: "alice@example.com",
      password: "password123",
    });
    expect(result).toEqual({ name: "Alice", email: "alice@example.com", password: "password123" });
  });

  it("rejects a password shorter than 8 characters", () => {
    expect(() =>
      registerSchema.parse({ name: "Alice", email: "alice@example.com", password: "short1" }),
    ).toThrow();
  });

  it("rejects an empty name", () => {
    expect(() =>
      registerSchema.parse({ name: "", email: "alice@example.com", password: "password123" }),
    ).toThrow();
  });

  it("rejects an invalid email", () => {
    expect(() =>
      registerSchema.parse({ name: "Alice", email: "not-an-email", password: "password123" }),
    ).toThrow();
  });
});

describe("loginSchema", () => {
  it("accepts a valid login", () => {
    const result = loginSchema.parse({ email: "alice@example.com", password: "anything" });
    expect(result).toEqual({ email: "alice@example.com", password: "anything" });
  });

  it("rejects an empty password", () => {
    expect(() => loginSchema.parse({ email: "alice@example.com", password: "" })).toThrow();
  });

  it("rejects an invalid email", () => {
    expect(() => loginSchema.parse({ email: "not-an-email", password: "anything" })).toThrow();
  });
});
