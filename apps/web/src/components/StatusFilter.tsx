import { TASK_STATUSES } from "@teampulse/shared";
import type { TaskStatus } from "@teampulse/shared";
import { STATUS_COLORS } from "../statusColors";

const ALL_STATUS_COLOR = "#374151";

interface StatusFilterProps {
  value: TaskStatus | "all";
  onChange: (value: TaskStatus | "all") => void;
}

function StatusFilter({ value, onChange }: StatusFilterProps) {
  const color = value === "all" ? ALL_STATUS_COLOR : STATUS_COLORS[value];

  return (
    <select
      aria-label="Status filter"
      className="status-select"
      value={value}
      style={{ backgroundColor: color, color: "#fff" }}
      onChange={(event) => onChange(event.target.value as TaskStatus | "all")}
    >
      <option value="all" style={{ backgroundColor: ALL_STATUS_COLOR, color: "#fff" }}>
        All statuses
      </option>
      {TASK_STATUSES.map((status) => (
        <option key={status} value={status} style={{ backgroundColor: STATUS_COLORS[status], color: "#fff" }}>
          {status.replace("_", " ")}
        </option>
      ))}
    </select>
  );
}

export default StatusFilter;
