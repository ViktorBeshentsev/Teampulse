import { useState } from "react";
import type { TaskPriority } from "@teampulse/shared";
import { TASK_PRIORITIES } from "@teampulse/shared";

const STORAGE_KEY = "teampulse.priorityFilter";

export type PriorityFilterValue = TaskPriority | "all";

function isPriorityFilterValue(value: string | null): value is PriorityFilterValue {
  return value === "all" || (TASK_PRIORITIES as readonly string[]).includes(value ?? "");
}

function readStoredFilter(): PriorityFilterValue {
  const stored = localStorage.getItem(STORAGE_KEY);
  return isPriorityFilterValue(stored) ? stored : "all";
}

export function usePriorityFilter() {
  const [priorityFilter, setPriorityFilterState] = useState<PriorityFilterValue>(readStoredFilter);

  const setPriorityFilter = (value: PriorityFilterValue) => {
    setPriorityFilterState(value);
    localStorage.setItem(STORAGE_KEY, value);
  };

  return [priorityFilter, setPriorityFilter] as const;
}
