import { TASK_PRIORITIES } from "@teampulse/shared";
import type { TaskPriority } from "@teampulse/shared";
import { PRIORITY_BADGE_CLASSES } from "../priorityColors";

interface PriorityFilterProps {
  value: TaskPriority | "all";
  onChange: (value: TaskPriority | "all") => void;
}

const PILL_BASE_CLASSES = "rounded-full border px-3 py-1 text-sm font-medium capitalize transition-colors";

const PRIORITY_FILTER_ACTIVE_CLASSES: Record<TaskPriority, string> = {
  low: "bg-slate-600 text-white border-slate-600",
  medium: "bg-primary text-white border-primary",
  high: "bg-danger text-white border-danger",
  urgent: "bg-danger-dark text-white border-danger-dark",
};

function PriorityFilter({ value, onChange }: PriorityFilterProps) {
  return (
    <div role="group" aria-label="Priority filter" className="inline-flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        aria-pressed={value === "all"}
        onClick={() => onChange("all")}
        className={`${PILL_BASE_CLASSES} ${
          value === "all"
            ? "border-ink bg-ink text-white"
            : "border-slate-300 bg-white text-slate-500 hover:border-slate-400"
        }`}
      >
        All
      </button>
      {TASK_PRIORITIES.map((priority) => {
        const isActive = value === priority;
        return (
          <button
            key={priority}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(priority)}
            className={`${PILL_BASE_CLASSES} ${
              isActive ? PRIORITY_FILTER_ACTIVE_CLASSES[priority] : `${PRIORITY_BADGE_CLASSES[priority]} hover:opacity-80`
            }`}
          >
            {priority}
          </button>
        );
      })}
    </div>
  );
}

export default PriorityFilter;
