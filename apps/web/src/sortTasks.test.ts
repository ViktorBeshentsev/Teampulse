import { describe, expect, it } from "vitest";
import type { Task } from "@teampulse/shared";
import { sortTasks } from "./sortTasks";

function makeTask(overrides: Partial<Task>): Task {
  return {
    id: "1",
    title: "Task",
    workspaceId: "ws-1",
    columnId: "col-1",
    key: "TP-1",
    priority: "medium",
    createdAt: "",
    updatedAt: "",
    ...overrides,
  };
}

describe("sortTasks", () => {
  it("'default' returns tasks in their original order, unchanged", () => {
    const tasks = [
      makeTask({ id: "1", title: "Zebra" }),
      makeTask({ id: "2", title: "Apple" }),
    ];

    expect(sortTasks(tasks, "default")).toEqual(tasks);
  });

  it("'title' sorts case-insensitively A-Z", () => {
    const tasks = [
      makeTask({ id: "1", title: "zebra task" }),
      makeTask({ id: "2", title: "Banana task" }),
      makeTask({ id: "3", title: "apple task" }),
    ];

    expect(sortTasks(tasks, "title").map((t) => t.id)).toEqual(["3", "2", "1"]);
  });

  it("'priority' orders Urgent -> High -> Medium -> Low", () => {
    const tasks = [
      makeTask({ id: "1", priority: "low" }),
      makeTask({ id: "2", priority: "urgent" }),
      makeTask({ id: "3", priority: "medium" }),
      makeTask({ id: "4", priority: "high" }),
    ];

    expect(sortTasks(tasks, "priority").map((t) => t.id)).toEqual(["2", "4", "3", "1"]);
  });

  it("preserves original relative order for tied priorities", () => {
    const tasks = [
      makeTask({ id: "1", title: "First urgent", priority: "urgent" }),
      makeTask({ id: "2", title: "Second urgent", priority: "urgent" }),
    ];

    expect(sortTasks(tasks, "priority").map((t) => t.id)).toEqual(["1", "2"]);
  });
});
