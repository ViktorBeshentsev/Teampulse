import { useDroppable } from "@dnd-kit/core";
import type { Task, TaskStatus } from "@teampulse/shared";
import { useUsers } from "../hooks/useUsers";
import { STATUS_BADGE_CLASSES } from "../statusColors";
import TaskCard from "./TaskCard";

interface BoardColumnProps {
  status: TaskStatus;
  tasks: Task[];
  onOpenTask: (id: string) => void;
}

function BoardColumn({ status, tasks, onOpenTask }: BoardColumnProps) {
  const usersQuery = useUsers();
  const { isOver, setNodeRef } = useDroppable({ id: status });

  const assigneeName = (assigneeId?: string) =>
    usersQuery.data?.find((user) => user.id === assigneeId)?.name;

  return (
    <div
      ref={setNodeRef}
      className={`flex w-72 shrink-0 flex-col gap-3 rounded-lg p-3 ${
        isOver ? "bg-primary-light/20 ring-2 ring-primary ring-inset" : "bg-slate-100"
      }`}
    >
      <div className="flex items-center gap-2">
        <span
          className={`rounded px-2 py-0.5 text-xs font-semibold capitalize ${STATUS_BADGE_CLASSES[status]}`}
        >
          {status.replace("_", " ")}
        </span>
        <span className="text-xs text-slate-400">{tasks.length}</span>
      </div>

      <div className="flex flex-col gap-2">
        {tasks.map((task) => (
          <TaskCard
            key={task.id}
            task={task}
            assigneeName={assigneeName(task.assigneeId)}
            onOpen={() => onOpenTask(task.id)}
          />
        ))}
      </div>
    </div>
  );
}

export default BoardColumn;
