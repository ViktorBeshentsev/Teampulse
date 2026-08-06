import { X } from "lucide-react";
import { TASK_PRIORITIES } from "@teampulse/shared";
import type { BoardColumn, Task, TaskPriority } from "@teampulse/shared";
import { useUpdateTask } from "../hooks/useTasks";
import { useUsers } from "../hooks/useUsers";
import { PRIORITY_BADGE_CLASSES } from "../priorityColors";
import { columnBadgeClasses } from "../columnColors";
import StoryPointsPicker from "./StoryPointsPicker";
import SlideOver from "./SlideOver";
import NotesSection from "./NotesSection";

interface TaskDetailPanelProps {
  task: Task;
  columns: BoardColumn[];
  onClose: () => void;
}

const selectClasses =
  "rounded border border-slate-300 px-2 py-1 text-xs focus:border-primary focus:outline-none";

function TaskDetailPanel({ task, columns, onClose }: TaskDetailPanelProps) {
  const updateTask = useUpdateTask();
  const usersQuery = useUsers();
  const currentColumn = columns.find((column) => column.id === task.columnId);
  const statusClasses = currentColumn
    ? columnBadgeClasses(currentColumn.position)
    : "border border-slate-300 bg-white text-slate-700";

  return (
    <SlideOver onClose={onClose}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-slate-400">{task.key}</p>
          <h2 className="text-lg font-semibold text-ink">{task.title}</h2>
        </div>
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
        {columns.length > 0 && (
          <select
            aria-label="Status"
            className={`rounded px-2 py-1 text-xs font-semibold focus:outline-none ${statusClasses}`}
            value={task.columnId}
            onChange={(event) =>
              updateTask.mutate({ id: task.id, input: { columnId: event.target.value } })
            }
          >
            {columns.map((column) => (
              <option key={column.id} value={column.id}>
                {column.label}
              </option>
            ))}
          </select>
        )}
        <select
          aria-label="Priority"
          className={`rounded px-2 py-1 text-xs font-medium capitalize focus:outline-none ${PRIORITY_BADGE_CLASSES[task.priority]}`}
          value={task.priority}
          onChange={(event) =>
            updateTask.mutate({ id: task.id, input: { priority: event.target.value as TaskPriority } })
          }
        >
          {TASK_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <select
          aria-label="Assignee"
          className={selectClasses}
          value={task.assigneeId ?? ""}
          onChange={(event) =>
            updateTask.mutate({ id: task.id, input: { assigneeId: event.target.value || null } })
          }
        >
          <option value="">Unassigned</option>
          {usersQuery.data?.map((user) => (
            <option key={user.id} value={user.id}>
              {user.name}
            </option>
          ))}
        </select>
      </div>

      {task.description && (
        <p className="mt-4 whitespace-pre-wrap text-sm text-slate-700">{task.description}</p>
      )}

      <div className="mt-4">
        <p className="mb-1.5 text-xs font-medium text-slate-600">Story points</p>
        <StoryPointsPicker
          value={task.storyPoints}
          onChange={(storyPoints) =>
            updateTask.mutate({ id: task.id, input: { storyPoints: storyPoints ?? null } })
          }
        />
      </div>

      <div className="mt-6 border-t border-slate-200 pt-4">
        <NotesSection taskId={task.id} />
      </div>
    </SlideOver>
  );
}

export default TaskDetailPanel;
