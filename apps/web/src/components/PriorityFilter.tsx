import { TASK_PRIORITIES } from "@teampulse/shared";
import type { TaskPriority } from "@teampulse/shared";
import { PRIORITY_COLORS } from "../priorityColors";

const ALL_PRIORITY_COLOR = "#374151";

interface PriorityFilterProps {
  value: TaskPriority | "all";
  onChange: (value: TaskPriority | "all") => void;
}

function PriorityFilter({ value, onChange }: PriorityFilterProps) {
  const color = value === "all" ? ALL_PRIORITY_COLOR : PRIORITY_COLORS[value];

  return (
    <select
      aria-label="Priority filter"
      className="priority-select"
      value={value}
      style={{ backgroundColor: color, color: "#fff" }}
      onChange={(event) => onChange(event.target.value as TaskPriority | "all")}
    >
      <option value="all" style={{ backgroundColor: ALL_PRIORITY_COLOR, color: "#fff" }}>
        All priorities
      </option>
      {TASK_PRIORITIES.map((priority) => (
        <option key={priority} value={priority} style={{ backgroundColor: PRIORITY_COLORS[priority], color: "#fff" }}>
          {priority}
        </option>
      ))}
    </select>
  );
}

export default PriorityFilter;

