import { useState } from "react";

const STORAGE_KEY = "teampulse.sortOption";

export type SortOption = "default" | "title" | "priority";

const SORT_OPTIONS: readonly SortOption[] = ["default", "title", "priority"];

function isSortOption(value: string | null): value is SortOption {
  return SORT_OPTIONS.includes(value as SortOption);
}

function readStoredSortOption(): SortOption {
  const stored = localStorage.getItem(STORAGE_KEY);
  return isSortOption(stored) ? stored : "default";
}

export function useSortOption() {
  const [sortOption, setSortOptionState] = useState<SortOption>(readStoredSortOption);

  const setSortOption = (value: SortOption) => {
    setSortOptionState(value);
    localStorage.setItem(STORAGE_KEY, value);
  };

  return [sortOption, setSortOption] as const;
}
