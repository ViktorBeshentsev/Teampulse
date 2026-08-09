import { describe, expect, it } from "vitest";
import type { Task } from "@teampulse/shared";
import { groupSubtasksWithParents, sortTasks } from "./sortTasks";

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

describe("groupSubtasksWithParents", () => {
  it("moves a subtask to immediately follow its parent, regardless of where the sort put it", () => {
    const parent = makeTask({ id: "parent", title: "Zebra parent", priority: "low" });
    const subtask = makeTask({ id: "child", title: "Apple subtask", parentTaskId: "parent", priority: "urgent" });
    const other = makeTask({ id: "other", title: "Middle task", priority: "medium" });

    // Sorted by priority, the subtask (urgent) would otherwise land first,
    // and the low-priority parent last — grouping must undo that split.
    const sorted = sortTasks([parent, subtask, other], "priority");
    expect(sorted.map((t) => t.id)).toEqual(["child", "other", "parent"]);

    expect(groupSubtasksWithParents(sorted).map((t) => t.id)).toEqual(["other", "parent", "child"]);
  });

  it("keeps multiple subtasks of the same parent adjacent, in their sorted relative order", () => {
    const parent = makeTask({ id: "parent", title: "Parent" });
    const childA = makeTask({ id: "childA", title: "B subtask", parentTaskId: "parent" });
    const childB = makeTask({ id: "childB", title: "A subtask", parentTaskId: "parent" });

    const sorted = sortTasks([parent, childA, childB], "title");
    expect(groupSubtasksWithParents(sorted).map((t) => t.id)).toEqual(["parent", "childB", "childA"]);
  });

  it("leaves a subtask in its sorted position when its parent isn't in the list", () => {
    const subtask = makeTask({ id: "child", title: "Orphaned subtask", parentTaskId: "missing-parent" });
    const other = makeTask({ id: "other", title: "Zzz other" });

    const sorted = sortTasks([other, subtask], "title");
    expect(groupSubtasksWithParents(sorted).map((t) => t.id)).toEqual(sorted.map((t) => t.id));
  });

  it("is a no-op for a list with no subtasks", () => {
    const tasks = [makeTask({ id: "1" }), makeTask({ id: "2" })];

    expect(groupSubtasksWithParents(tasks).map((t) => t.id)).toEqual(["1", "2"]);
  });
});
