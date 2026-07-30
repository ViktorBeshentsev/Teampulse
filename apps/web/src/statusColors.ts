import type { TaskStatus } from "@teampulse/shared";

export const STATUS_COLORS: Record<TaskStatus, string> = {
  todo: "#6b7280",
  in_progress: "#d97706",
  review: "#7c3aed",
  done: "#16a34a",
};
