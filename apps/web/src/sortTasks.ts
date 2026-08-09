import { TASK_PRIORITIES } from "@teampulse/shared";
import type { Task } from "@teampulse/shared";
import type { SortOption } from "./hooks/useSortOption";

export function sortTasks(tasks: Task[], sortOption: SortOption): Task[] {
  if (sortOption === "title") {
    return [...tasks].sort((a, b) => a.title.localeCompare(b.title));
  }
  if (sortOption === "priority") {
    // TASK_PRIORITIES is ascending severity (low..urgent); sort by descending
    // index to get Urgent -> Low without a separate rank map.
    return [...tasks].sort(
      (a, b) => TASK_PRIORITIES.indexOf(b.priority) - TASK_PRIORITIES.indexOf(a.priority),
    );
  }
  return tasks;
}

// Applied after sortTasks — pulls every subtask out of wherever the chosen
// sort put it and reinserts it immediately after its own parent, so a
// subtask never drifts away from its parent regardless of sort option.
// Subtasks of the same parent keep their relative order to each other (which
// falls out naturally from a stable re-pass over the already-sorted array).
// A subtask whose parent isn't in this same list (filtered out, or on a
// different board/column) is left exactly where the sort put it.
export function groupSubtasksWithParents(tasks: Task[]): Task[] {
  const idsInList = new Set(tasks.map((task) => task.id));
  const childrenByParentId = new Map<string, Task[]>();
  for (const task of tasks) {
    if (task.parentTaskId && idsInList.has(task.parentTaskId)) {
      const siblings = childrenByParentId.get(task.parentTaskId) ?? [];
      siblings.push(task);
      childrenByParentId.set(task.parentTaskId, siblings);
    }
  }

  const result: Task[] = [];
  for (const task of tasks) {
    if (task.parentTaskId && idsInList.has(task.parentTaskId)) {
      continue;
    }
    result.push(task);
    const children = childrenByParentId.get(task.id);
    if (children) {
      result.push(...children);
    }
  }
  return result;
}
