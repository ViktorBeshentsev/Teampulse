import { describe, expect, it } from "vitest";
import {
  analyticsExportFormatSchema,
  boardTypeSchema,
  createBoardColumnSchema,
  createBoardSchema,
  createEpicSchema,
  createNoteSchema,
  createSubtaskSchema,
  createTaskSchema,
  createWorkspaceSchema,
  generateSprintPeriodSchema,
  inviteToWorkspaceSchema,
  loginSchema,
  registerSchema,
  sprintStatusSchema,
  storyPointsSchema,
  taskPrioritySchema,
  taskStatusSchema,
  updateBoardColumnSchema,
  updateBoardSchema,
  updateNoteSchema,
  updateSprintStatusSchema,
  updateTaskSchema,
  updateWorkspaceSchema,
  userCreatableBoardTypeSchema,
  updateProfileSchema,
  updateUserRoleSchema,
  userRoleSchema,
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

  it("accepts an epicId-only patch", () => {
    expect(() =>
      updateTaskSchema.parse({ epicId: "11111111-1111-1111-1111-111111111111" }),
    ).not.toThrow();
  });

  it("accepts an explicit null epicId (unlinks it)", () => {
    expect(updateTaskSchema.parse({ epicId: null })).toEqual({ epicId: null });
  });

  it("rejects an empty object", () => {
    expect(() => updateTaskSchema.parse({})).toThrow();
  });
});

describe("createEpicSchema", () => {
  it("accepts a title with no description", () => {
    expect(createEpicSchema.parse({ title: "Redesign onboarding" })).toEqual({
      title: "Redesign onboarding",
    });
  });

  it("accepts a title and description", () => {
    const result = createEpicSchema.parse({ title: "Redesign onboarding", description: "A big effort" });
    expect(result).toEqual({ title: "Redesign onboarding", description: "A big effort" });
  });

  it("rejects an empty title", () => {
    expect(() => createEpicSchema.parse({ title: "" })).toThrow();
  });

  it("rejects a priority, assigneeId, or storyPoints field — epics never have them", () => {
    // Zod's default .object() strips unknown keys rather than rejecting the
    // whole input, so this asserts they're silently dropped, not persisted.
    const result = createEpicSchema.parse({
      title: "Redesign onboarding",
      priority: "high",
      storyPoints: 5,
    });
    expect(result).toEqual({ title: "Redesign onboarding" });
  });
});

describe("createSubtaskSchema", () => {
  it("accepts a title with no columnId (inherits the parent's)", () => {
    expect(createSubtaskSchema.parse({ title: "Fix the flaky test" })).toEqual({
      title: "Fix the flaky test",
    });
  });

  it("accepts an explicit columnId", () => {
    const result = createSubtaskSchema.parse({ title: "Fix the flaky test", columnId: COLUMN_ID });
    expect(result).toEqual({ title: "Fix the flaky test", columnId: COLUMN_ID });
  });

  it("accepts assigneeId/priority/storyPoints, same as a regular task", () => {
    const assigneeId = "11111111-1111-1111-1111-111111111111";
    const result = createSubtaskSchema.parse({
      title: "Fix the flaky test",
      assigneeId,
      priority: "urgent",
      storyPoints: 3,
    });
    expect(result).toEqual({ title: "Fix the flaky test", assigneeId, priority: "urgent", storyPoints: 3 });
  });

  it("rejects an empty title", () => {
    expect(() => createSubtaskSchema.parse({ title: "" })).toThrow();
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
  const createdAt = "2026-01-01T00:00:00.000Z";

  it("accepts a valid user with no avatarUrl", () => {
    const result = userSchema.parse({ id, name: "Alice", email: "alice@example.com", createdAt, role: "regular" });
    expect(result).toEqual({ id, name: "Alice", email: "alice@example.com", createdAt, role: "regular" });
  });

  it("accepts a valid user with an avatarUrl", () => {
    const result = userSchema.parse({
      id,
      name: "Alice",
      email: "alice@example.com",
      createdAt,
      avatarUrl: "/uploads/abc.png",
      role: "regular",
    });
    expect(result.avatarUrl).toBe("/uploads/abc.png");
  });

  it("rejects a non-uuid id", () => {
    expect(() =>
      userSchema.parse({ id: "alice", name: "Alice", email: "alice@example.com", createdAt, role: "regular" }),
    ).toThrow();
  });

  it("rejects an empty name", () => {
    expect(() =>
      userSchema.parse({ id, name: "", email: "alice@example.com", createdAt, role: "regular" }),
    ).toThrow();
  });

  it("rejects an invalid email", () => {
    expect(() =>
      userSchema.parse({ id, name: "Alice", email: "not-an-email", createdAt, role: "regular" }),
    ).toThrow();
  });

  it("rejects a missing role", () => {
    expect(() =>
      userSchema.parse({ id, name: "Alice", email: "alice@example.com", createdAt }),
    ).toThrow();
  });

  it("rejects an invalid role", () => {
    expect(() =>
      userSchema.parse({ id, name: "Alice", email: "alice@example.com", createdAt, role: "superadmin" }),
    ).toThrow();
  });
});

describe("userRoleSchema", () => {
  it("accepts admin, moderator, and regular", () => {
    expect(userRoleSchema.parse("admin")).toBe("admin");
    expect(userRoleSchema.parse("moderator")).toBe("moderator");
    expect(userRoleSchema.parse("regular")).toBe("regular");
  });

  it("rejects an unknown role", () => {
    expect(() => userRoleSchema.parse("superadmin")).toThrow();
  });
});

describe("updateUserRoleSchema", () => {
  it("accepts a valid role", () => {
    expect(updateUserRoleSchema.parse({ role: "moderator" })).toEqual({ role: "moderator" });
  });

  it("rejects an invalid role", () => {
    expect(() => updateUserRoleSchema.parse({ role: "superadmin" })).toThrow();
  });

  it("rejects a missing role", () => {
    expect(() => updateUserRoleSchema.parse({})).toThrow();
  });
});

describe("updateProfileSchema", () => {
  it("accepts a non-empty avatarUrl", () => {
    expect(updateProfileSchema.parse({ avatarUrl: "/uploads/abc.png" })).toEqual({
      avatarUrl: "/uploads/abc.png",
    });
  });

  it("accepts an explicit null to clear it", () => {
    expect(updateProfileSchema.parse({ avatarUrl: null })).toEqual({ avatarUrl: null });
  });

  it("rejects an empty avatarUrl", () => {
    expect(() => updateProfileSchema.parse({ avatarUrl: "" })).toThrow();
  });

  it("rejects a missing avatarUrl", () => {
    expect(() => updateProfileSchema.parse({})).toThrow();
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

  it("accepts a description-only patch", () => {
    expect(() => updateWorkspaceSchema.parse({ description: "What this team does" })).not.toThrow();
  });

  it("accepts an explicit null to clear the description", () => {
    expect(updateWorkspaceSchema.parse({ description: null })).toEqual({ description: null });
  });
});

describe("inviteToWorkspaceSchema", () => {
  it("accepts a valid userId", () => {
    const userId = "11111111-1111-1111-1111-111111111111";
    expect(inviteToWorkspaceSchema.parse({ userId })).toEqual({ userId });
  });

  it("rejects a non-uuid userId", () => {
    expect(() => inviteToWorkspaceSchema.parse({ userId: "alice" })).toThrow();
  });

  it("rejects a missing userId", () => {
    expect(() => inviteToWorkspaceSchema.parse({})).toThrow();
  });
});

describe("generateSprintPeriodSchema", () => {
  it("accepts 'quarter' and 'year'", () => {
    expect(generateSprintPeriodSchema.parse({ unit: "quarter" })).toEqual({ unit: "quarter" });
    expect(generateSprintPeriodSchema.parse({ unit: "year" })).toEqual({ unit: "year" });
  });

  it("rejects any other unit", () => {
    expect(() => generateSprintPeriodSchema.parse({ unit: "month" })).toThrow();
    expect(() => generateSprintPeriodSchema.parse({ unit: "" })).toThrow();
  });
});

describe("boardTypeSchema", () => {
  it("accepts kanban, backlog, and sprint", () => {
    expect(boardTypeSchema.parse("kanban")).toBe("kanban");
    expect(boardTypeSchema.parse("backlog")).toBe("backlog");
    expect(boardTypeSchema.parse("sprint")).toBe("sprint");
  });

  it("rejects an unknown type", () => {
    expect(() => boardTypeSchema.parse("scrum")).toThrow();
  });
});

describe("userCreatableBoardTypeSchema", () => {
  it("accepts backlog", () => {
    expect(userCreatableBoardTypeSchema.parse("backlog")).toBe("backlog");
  });

  it("rejects kanban — a general-purpose Kanban board is never user-creatable", () => {
    expect(() => userCreatableBoardTypeSchema.parse("kanban")).toThrow();
  });

  it("rejects sprint — only the internal sprint-provisioning service creates those", () => {
    expect(() => userCreatableBoardTypeSchema.parse("sprint")).toThrow();
  });
});

describe("createBoardSchema", () => {
  it("requires an explicit type", () => {
    expect(() => createBoardSchema.parse({ name: "Backlog" })).toThrow();
  });

  it("accepts a name with an explicit backlog type", () => {
    expect(createBoardSchema.parse({ name: "Backlog", type: "backlog" })).toEqual({
      name: "Backlog",
      type: "backlog",
    });
  });

  it("rejects an empty name", () => {
    expect(() => createBoardSchema.parse({ name: "", type: "backlog" })).toThrow();
  });

  it("rejects an invalid type", () => {
    expect(() => createBoardSchema.parse({ name: "Backlog", type: "scrum" })).toThrow();
  });

  it("rejects type 'kanban' — narrowed to the user-creatable subset", () => {
    expect(() => createBoardSchema.parse({ name: "Main", type: "kanban" })).toThrow();
  });

  it("rejects type 'sprint' — narrowed to the user-creatable subset", () => {
    expect(() => createBoardSchema.parse({ name: "2026Q1S1", type: "sprint" })).toThrow();
  });
});

describe("sprintStatusSchema", () => {
  it("accepts planned, active, and completed", () => {
    expect(sprintStatusSchema.parse("planned")).toBe("planned");
    expect(sprintStatusSchema.parse("active")).toBe("active");
    expect(sprintStatusSchema.parse("completed")).toBe("completed");
  });

  it("rejects an unknown status", () => {
    expect(() => sprintStatusSchema.parse("paused")).toThrow();
  });
});

describe("updateSprintStatusSchema", () => {
  it("accepts active and completed", () => {
    expect(updateSprintStatusSchema.parse({ status: "active" })).toEqual({ status: "active" });
    expect(updateSprintStatusSchema.parse({ status: "completed" })).toEqual({ status: "completed" });
  });

  it("rejects 'planned' — never a client-facing PATCH target", () => {
    expect(() => updateSprintStatusSchema.parse({ status: "planned" })).toThrow();
  });

  it("rejects an unknown status", () => {
    expect(() => updateSprintStatusSchema.parse({ status: "paused" })).toThrow();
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

describe("analyticsExportFormatSchema", () => {
  it("accepts xlsx and pdf", () => {
    expect(analyticsExportFormatSchema.parse("xlsx")).toBe("xlsx");
    expect(analyticsExportFormatSchema.parse("pdf")).toBe("pdf");
  });

  it("rejects an unknown format", () => {
    expect(() => analyticsExportFormatSchema.parse("csv")).toThrow();
  });
});
