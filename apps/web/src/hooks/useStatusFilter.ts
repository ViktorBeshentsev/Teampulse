import { useState } from "react";
import type { TaskStatus } from "@teampulse/shared";
import { TASK_STATUSES } from "@teampulse/shared";

const STORAGE_KEY = "teampulse.statusFilter";

export type StatusFilterValue = TaskStatus | "all";

function isStatusFilterValue(value: string | null): value is StatusFilterValue {
  return value === "all" || (TASK_STATUSES as readonly string[]).includes(value ?? "");
}

function readStoredFilter(): StatusFilterValue {
  const stored = localStorage.getItem(STORAGE_KEY);
  return isStatusFilterValue(stored) ? stored : "all";
}

export function useStatusFilter() {
  const [statusFilter, setStatusFilterState] = useState<StatusFilterValue>(readStoredFilter);

  const setStatusFilter = (value: StatusFilterValue) => {
    setStatusFilterState(value);
    localStorage.setItem(STORAGE_KEY, value);
  };

  return [statusFilter, setStatusFilter] as const;
}
