import type { Task } from "@teampulse/shared";
import { useUsers } from "../hooks/useUsers";
import { PRIORITY_BADGE_CLASSES } from "../priorityColors";
import SubtaskParentHeader from "./SubtaskParentHeader";

interface BacklogListProps {
  tasks: Task[];
  onOpenTask: (taskKey: string) => void;
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

// The flat, priority-sorted issue list a "backlog"-type board renders instead
// of KanbanBoard's columns — no drag-to-reorder yet (Task has no rank/position
// field), so ordering here just follows the same sortedTasks BoardPage already
// computes for the Kanban view.
function BacklogList({ tasks, onOpenTask }: BacklogListProps) {
  const usersQuery = useUsers();
  const assigneeName = (assigneeId?: string) =>
    usersQuery.data?.find((user) => user.id === assigneeId)?.name;

  if (tasks.length === 0) {
    return <p className="text-sm text-slate-500">No tasks yet.</p>;
  }

  return (
    <div className="flex flex-col divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
      {tasks.map((task) => {
        const name = assigneeName(task.assigneeId);
        return (
          <div
            key={task.id}
            role="button"
            tabIndex={0}
            onClick={() => onOpenTask(task.key)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onOpenTask(task.key);
              }
            }}
            className="flex cursor-pointer flex-col gap-1 px-3 py-2.5 hover:bg-slate-50"
          >
            <SubtaskParentHeader parentTaskId={task.parentTaskId} />
            <div className="flex items-center gap-3">
              <span className="whitespace-nowrap text-xs font-semibold text-slate-400">{task.key}</span>
              <span className="flex-1 truncate text-sm font-medium text-ink">{task.title}</span>
              <span
                className={`whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium capitalize ${PRIORITY_BADGE_CLASSES[task.priority]}`}
              >
                {task.priority}
              </span>
              {task.storyPoints !== undefined && (
                <span
                  className="whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium bg-slate-100 text-slate-600 border border-slate-300"
                  title="Story points"
                >
                  {task.storyPoints} pts
                </span>
              )}
              {name ? (
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-light/40 text-xs font-semibold text-primary-dark"
                  title={name}
                >
                  {initials(name)}
                </span>
              ) : (
                <span className="whitespace-nowrap text-xs text-slate-400">Unassigned</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default BacklogList;
