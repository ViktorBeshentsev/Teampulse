import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import type { Task } from "@teampulse/shared";
import { PRIORITY_BADGE_CLASSES } from "../priorityColors";
import GithubIntegration from "./GithubIntegration";
import SubtaskParentHeader from "./SubtaskParentHeader";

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
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
    data: { columnId: task.columnId },
  });

  return (
    <div className="flex flex-col gap-1">
      <SubtaskParentHeader parentTaskId={task.parentTaskId} />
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
          <span className="whitespace-nowrap text-xs font-semibold text-slate-400">{task.key}</span>
          <span className="text-sm font-medium text-ink">{task.title}</span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span
              className={`rounded px-2 py-0.5 text-xs font-medium capitalize ${PRIORITY_BADGE_CLASSES[task.priority]}`}
            >
              {task.priority}
            </span>
            {task.storyPoints !== undefined && (
              <span
                className="rounded px-2 py-0.5 text-xs font-medium bg-slate-100 text-slate-600 border border-slate-300"
                title="Story points"
              >
                {task.storyPoints} pts
              </span>
            )}
          </div>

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

        <div className="flex items-center justify-end gap-2" onClick={(event) => event.stopPropagation()}>
          <GithubIntegration task={task} />
        </div>
      </div>
    </div>
  );
}

export default TaskCard;
