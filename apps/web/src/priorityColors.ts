import type { TaskPriority } from "@teampulse/shared";

export const PRIORITY_BADGE_CLASSES: Record<TaskPriority, string> = {
  low: "bg-slate-100 text-slate-600 border border-slate-300",
  medium: "bg-primary-light/40 text-primary-dark border border-primary-light",
  high: "bg-danger-light/40 text-danger-dark border border-danger-light",
  urgent: "bg-danger/15 text-danger border border-danger/40",
};
