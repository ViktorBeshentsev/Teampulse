import { describe, expect, it } from "vitest";
import {
  boardTypeSchema,
  createBoardColumnSchema,
  createBoardSchema,
  createNoteSchema,
  createTaskSchema,
  createWorkspaceSchema,
  loginSchema,
  registerSchema,
  storyPointsSchema,
  taskPrioritySchema,
  taskStatusSchema,
  updateBoardColumnSchema,
  updateBoardSchema,
  updateNoteSchema,
  updateTaskSchema,
  updateWorkspaceSchema,
  userSchema,
  workspaceKeySchema,
} from "./schemas.js";

const COLUMN_ID = "33333333-3333-3333-3333-333333333333";

describe("createTaskSchema", () => {
  it("accepts a title + columnId", () => {
    const result = createTaskSchema.parse({ title: "Write docs", columnId: COLUMN_ID });
    expect(result).toEqual({ title: "Write docs", columnId: COLUMN_ID });
  });

  it("rejects a title-only input (columnId is required)", () => {
    expect(() => createTaskSchema.parse({ title: "Write docs" })).toThrow();
  });

  it("rejects an empty title", () => {
    expect(() => createTaskSchema.parse({ title: "", columnId: COLUMN_ID })).toThrow();
  });

  it("rejects a non-uuid columnId", () => {
    expect(() => createTaskSchema.parse({ title: "Write docs", columnId: "not-a-column" })).toThrow();
  });

  it("accepts an assigneeId", () => {
    const assigneeId = "11111111-1111-1111-1111-111111111111";
    const result = createTaskSchema.parse({ title: "Write docs", columnId: COLUMN_ID, assigneeId });
    expect(result).toEqual({ title: "Write docs", columnId: COLUMN_ID, assigneeId });
  });

  it("rejects a non-uuid assigneeId", () => {
    expect(() =>
      createTaskSchema.parse({ title: "Write docs", columnId: COLUMN_ID, assigneeId: "alice" }),
    ).toThrow();
  });

  it("accepts a priority", () => {
    const result = createTaskSchema.parse({ title: "Write docs", columnId: COLUMN_ID, priority: "high" });
    expect(result).toEqual({ title: "Write docs", columnId: COLUMN_ID, priority: "high" });
  });

  it("rejects an invalid priority", () => {
    expect(() =>
      createTaskSchema.parse({ title: "Write docs", columnId: COLUMN_ID, priority: "urgent-ish" }),
    ).toThrow();
  });

  it("accepts story points from the Fibonacci set", () => {
    const result = createTaskSchema.parse({ title: "Write docs", columnId: COLUMN_ID, storyPoints: 5 });
    expect(result).toEqual({ title: "Write docs", columnId: COLUMN_ID, storyPoints: 5 });
  });

  it("rejects a story point value outside the Fibonacci set", () => {
    expect(() =>
      createTaskSchema.parse({ title: "Write docs", columnId: COLUMN_ID, storyPoints: 4 }),
    ).toThrow();
  });
});

describe("updateTaskSchema", () => {
  it("accepts a columnId-only patch", () => {
    expect(() => updateTaskSchema.parse({ columnId: COLUMN_ID })).not.toThrow();
  });

  it("accepts an assigneeId-only patch", () => {
    expect(() => updateTaskSchema.parse({ assigneeId: "11111111-1111-1111-1111-111111111111" })).not.toThrow();
  });

  it("accepts a priority-only patch", () => {
    expect(() => updateTaskSchema.parse({ priority: "urgent" })).not.toThrow();
  });

  it("accepts a storyPoints-only patch", () => {
    expect(() => updateTaskSchema.parse({ storyPoints: 13 })).not.toThrow();
  });

  it("accepts an explicit null storyPoints (clears it)", () => {
    expect(updateTaskSchema.parse({ storyPoints: null })).toEqual({ storyPoints: null });
  });

  it("accepts an explicit null assigneeId (unassigns it)", () => {
    expect(updateTaskSchema.parse({ assigneeId: null })).toEqual({ assigneeId: null });
  });

  it("rejects an empty object", () => {
    expect(() => updateTaskSchema.parse({})).toThrow();
  });
});

describe("storyPointsSchema", () => {
  it("accepts every value in the Fibonacci set", () => {
    for (const value of [0, 1, 2, 3, 5, 8, 13, 21]) {
      expect(storyPointsSchema.parse(value)).toBe(value);
    }
  });

  it("rejects a value outside the set", () => {
    expect(() => storyPointsSchema.parse(4)).toThrow();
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

describe("workspaceKeySchema", () => {
  it("accepts 2-6 uppercase letters", () => {
    expect(workspaceKeySchema.parse("TP")).toBe("TP");
    expect(workspaceKeySchema.parse("TEAMPU")).toBe("TEAMPU");
  });

  it("rejects lowercase, digits, or out-of-range length", () => {
    expect(() => workspaceKeySchema.parse("tp")).toThrow();
    expect(() => workspaceKeySchema.parse("T1")).toThrow();
    expect(() => workspaceKeySchema.parse("A")).toThrow();
    expect(() => workspaceKeySchema.parse("TOOLONGKEY")).toThrow();
  });
});

describe("createWorkspaceSchema", () => {
  it("accepts a name and key", () => {
    expect(createWorkspaceSchema.parse({ name: "TeamPulse", key: "TP" })).toEqual({
      name: "TeamPulse",
      key: "TP",
    });
  });

  it("rejects an empty name", () => {
    expect(() => createWorkspaceSchema.parse({ name: "", key: "TP" })).toThrow();
  });

  it("rejects an invalid key", () => {
    expect(() => createWorkspaceSchema.parse({ name: "TeamPulse", key: "tp" })).toThrow();
  });
});

describe("updateWorkspaceSchema", () => {
  it("accepts a name-only patch", () => {
    expect(() => updateWorkspaceSchema.parse({ name: "Renamed" })).not.toThrow();
  });

  it("accepts a key-only patch", () => {
    expect(() => updateWorkspaceSchema.parse({ key: "NEW" })).not.toThrow();
  });

  it("rejects an empty object", () => {
    expect(() => updateWorkspaceSchema.parse({})).toThrow();
  });
});

describe("boardTypeSchema", () => {
  it("accepts kanban and backlog", () => {
    expect(boardTypeSchema.parse("kanban")).toBe("kanban");
    expect(boardTypeSchema.parse("backlog")).toBe("backlog");
  });

  it("rejects an unknown type", () => {
    expect(() => boardTypeSchema.parse("scrum")).toThrow();
  });
});

describe("createBoardSchema", () => {
  it("accepts a name with no type (type is optional)", () => {
    expect(createBoardSchema.parse({ name: "Backlog" })).toEqual({ name: "Backlog" });
  });

  it("accepts an explicit type", () => {
    expect(createBoardSchema.parse({ name: "Backlog", type: "backlog" })).toEqual({
      name: "Backlog",
      type: "backlog",
    });
  });

  it("rejects an empty name", () => {
    expect(() => createBoardSchema.parse({ name: "" })).toThrow();
  });

  it("rejects an invalid type", () => {
    expect(() => createBoardSchema.parse({ name: "Backlog", type: "scrum" })).toThrow();
  });
});

describe("updateBoardSchema", () => {
  it("accepts a name-only patch", () => {
    expect(() => updateBoardSchema.parse({ name: "Renamed" })).not.toThrow();
  });

  it("accepts a position-only patch", () => {
    expect(() => updateBoardSchema.parse({ position: 2 })).not.toThrow();
  });

  it("rejects a negative position", () => {
    expect(() => updateBoardSchema.parse({ position: -1 })).toThrow();
  });

  it("rejects an empty object", () => {
    expect(() => updateBoardSchema.parse({})).toThrow();
  });
});

describe("createBoardColumnSchema", () => {
  it("accepts a label", () => {
    expect(createBoardColumnSchema.parse({ label: "Code Review" })).toEqual({ label: "Code Review" });
  });

  it("rejects an empty label", () => {
    expect(() => createBoardColumnSchema.parse({ label: "" })).toThrow();
  });
});

describe("updateBoardColumnSchema", () => {
  it("accepts a label-only patch", () => {
    expect(() => updateBoardColumnSchema.parse({ label: "Renamed" })).not.toThrow();
  });

  it("accepts a position-only patch", () => {
    expect(() => updateBoardColumnSchema.parse({ position: 1 })).not.toThrow();
  });

  it("rejects an empty object", () => {
    expect(() => updateBoardColumnSchema.parse({})).toThrow();
  });
});
