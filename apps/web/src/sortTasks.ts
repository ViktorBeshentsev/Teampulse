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
