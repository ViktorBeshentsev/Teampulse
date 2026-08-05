import { X } from "lucide-react";
import type { Task } from "@teampulse/shared";
import { STATUS_BADGE_CLASSES } from "../statusColors";
import { PRIORITY_BADGE_CLASSES } from "../priorityColors";
import SlideOver from "./SlideOver";
import NotesSection from "./NotesSection";

interface TaskDetailPanelProps {
  task: Task;
  assigneeName?: string;
  onClose: () => void;
}

function TaskDetailPanel({ task, assigneeName, onClose }: TaskDetailPanelProps) {
  return (
    <SlideOver onClose={onClose}>
      <div className="flex items-start justify-between gap-4">
        <h2 className="text-lg font-semibold text-ink">{task.title}</h2>
        <button
          type="button"
          aria-label="Close"
          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          onClick={onClose}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span
          className={`rounded px-2 py-0.5 text-xs font-medium capitalize ${STATUS_BADGE_CLASSES[task.status]}`}
        >
          {task.status.replace("_", " ")}
        </span>
        <span
          className={`rounded px-2 py-0.5 text-xs font-medium capitalize ${PRIORITY_BADGE_CLASSES[task.priority]}`}
        >
          {task.priority}
        </span>
        <span className="text-xs text-slate-500">{assigneeName ?? "Unassigned"}</span>
      </div>

      {task.description && (
        <p className="mt-4 whitespace-pre-wrap text-sm text-slate-700">{task.description}</p>
      )}

      <div className="mt-6 border-t border-slate-200 pt-4">
        <NotesSection taskId={task.id} />
      </div>
    </SlideOver>
  );
}

export default TaskDetailPanel;
