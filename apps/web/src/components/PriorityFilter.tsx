import { TASK_PRIORITIES } from "@teampulse/shared";
import type { TaskPriority } from "@teampulse/shared";
import { PRIORITY_BADGE_CLASSES } from "../priorityColors";

interface PriorityFilterProps {
  value: TaskPriority | "all";
  onChange: (value: TaskPriority | "all") => void;
}

function PriorityFilter({ value, onChange }: PriorityFilterProps) {
  const badgeClasses =
    value === "all" ? "bg-slate-100 text-slate-600 border border-slate-300" : PRIORITY_BADGE_CLASSES[value];

  return (
    <div className="flex items-center gap-2">
      <select
        aria-label="Priority filter"
        className="rounded border border-slate-300 px-2 py-1 text-sm capitalize focus:border-primary focus:outline-none"
        value={value}
        onChange={(event) => onChange(event.target.value as TaskPriority | "all")}
      >
        <option value="all">All priorities</option>
        {TASK_PRIORITIES.map((priority) => (
          <option key={priority} value={priority}>
            {priority}
          </option>
        ))}
      </select>
      <span className={`rounded px-2 py-0.5 text-xs font-medium capitalize ${badgeClasses}`}>
        {value === "all" ? "All" : value}
      </span>
    </div>
  );
}

export default PriorityFilter;
