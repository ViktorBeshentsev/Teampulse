import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { TASK_STATUSES } from "@teampulse/shared";
import type { Task, TaskStatus } from "@teampulse/shared";
import { useUpdateTask } from "../hooks/useTasks";
import { PRIORITY_BADGE_CLASSES } from "../priorityColors";
import GithubIntegration from "./GithubIntegration";

interface TaskCardProps {
  task: Task;
  assigneeName?: string;
  onOpen: () => void;
  isOverlay?: boolean;
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function TaskCard({ task, assigneeName, onOpen, isOverlay }: TaskCardProps) {
  const updateTask = useUpdateTask();
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
    data: { status: task.status },
  });

  return (
    <div
      ref={setNodeRef}
      onClick={onOpen}
      style={{ transform: CSS.Translate.toString(transform) }}
      className={`flex cursor-pointer flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-sm hover:border-primary-light ${
        isDragging ? "opacity-40" : ""
      } ${isOverlay ? "rotate-2 scale-105 shadow-lg" : ""}`}
    >
      <div className="flex items-center gap-2">
        <span
          {...listeners}
          {...attributes}
          data-testid="drag-handle"
          aria-label="Drag task"
          className="cursor-grab text-slate-300 hover:text-slate-500 active:cursor-grabbing"
        >
          <GripVertical className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="text-sm font-medium text-ink">{task.title}</span>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span
          className={`rounded px-2 py-0.5 text-xs font-medium capitalize ${PRIORITY_BADGE_CLASSES[task.priority]}`}
        >
          {task.priority}
        </span>

        {assigneeName ? (
          <span
            className="flex h-6 w-6 items-center justify-center rounded-full bg-primary-light/40 text-xs font-semibold text-primary-dark"
            title={assigneeName}
          >
            {initials(assigneeName)}
          </span>
        ) : (
          <span className="text-xs text-slate-400">Unassigned</span>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <div onClick={(event) => event.stopPropagation()}>
          <select
            aria-label="Status"
            className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs capitalize"
            value={task.status}
            onChange={(event) =>
              updateTask.mutate({ id: task.id, input: { status: event.target.value as TaskStatus } })
            }
          >
            {TASK_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status.replace("_", " ")}
              </option>
            ))}
          </select>
        </div>

        <GithubIntegration task={task} />
      </div>
    </div>
  );
}

export default TaskCard;
