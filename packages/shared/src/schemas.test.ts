import { describe, expect, it } from "vitest";
import { createTaskSchema, taskStatusSchema, updateTaskSchema } from "./schemas.js";

describe("createTaskSchema", () => {
  it("accepts a title-only input", () => {
    const result = createTaskSchema.parse({ title: "Write docs" });
    expect(result).toEqual({ title: "Write docs" });
  });

  it("rejects an empty title", () => {
    expect(() => createTaskSchema.parse({ title: "" })).toThrow();
  });

  it("accepts an assignee", () => {
    const result = createTaskSchema.parse({ title: "Write docs", assignee: "alice" });
    expect(result).toEqual({ title: "Write docs", assignee: "alice" });
  });

  it("rejects an empty assignee", () => {
    expect(() => createTaskSchema.parse({ title: "Write docs", assignee: "" })).toThrow();
  });
});

describe("updateTaskSchema", () => {
  it("accepts a single field", () => {
    expect(() => updateTaskSchema.parse({ status: "done" })).not.toThrow();
  });

  it("accepts an assignee-only patch", () => {
    expect(() => updateTaskSchema.parse({ assignee: "bob" })).not.toThrow();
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
