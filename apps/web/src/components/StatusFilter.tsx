import { TASK_STATUSES } from "@teampulse/shared";
import type { TaskStatus } from "@teampulse/shared";
import { STATUS_COLORS } from "../statusColors";

interface StatusFilterProps {
  value: TaskStatus | "all";
  onChange: (value: TaskStatus | "all") => void;
}

function StatusFilter({ value, onChange }: StatusFilterProps) {
  return (
    <div className="status-filter">
      <button className={value === "all" ? "active" : ""} onClick={() => onChange("all")}>
        All
      </button>
      {TASK_STATUSES.map((status) => (
        <button
          key={status}
          className={value === status ? "active" : ""}
          style={{ backgroundColor: STATUS_COLORS[status], color: "#fff" }}
          onClick={() => onChange(status)}
        >
          {status.replace("_", " ")}
        </button>
      ))}
    </div>
  );
}

export default StatusFilter;
