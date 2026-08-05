import type { TaskStatus } from "@teampulse/shared";

export const STATUS_BADGE_CLASSES: Record<TaskStatus, string> = {
  todo: "bg-slate-100 text-slate-600 border border-slate-300",
  in_progress: "bg-primary-light/40 text-primary-dark border border-primary-light",
  review: "bg-accent/15 text-accent border border-accent/40",
  done: "bg-primary-dark/10 text-primary-dark border border-primary-dark/30",
};
