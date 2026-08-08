import { useDroppable } from "@dnd-kit/core";
import type { BoardColumn as BoardColumnType, Task } from "@teampulse/shared";
import { useUsers } from "../hooks/useUsers";
import { columnBadgeClasses } from "../columnColors";
import TaskCard from "./TaskCard";

interface BoardColumnProps {
  column: BoardColumnType;
  tasks: Task[];
  onOpenTask: (taskKey: string) => void;
}

function BoardColumn({ column, tasks, onOpenTask }: BoardColumnProps) {
  const usersQuery = useUsers();
  const { isOver, setNodeRef } = useDroppable({ id: column.id });

  const assignee = (assigneeId?: string) => usersQuery.data?.find((user) => user.id === assigneeId);

  return (
    <div
      ref={setNodeRef}
      className={`flex w-80 shrink-0 flex-col gap-3 rounded-lg p-3 ${
        isOver ? "bg-primary-light/20 ring-2 ring-primary ring-inset" : "bg-slate-100"
      }`}
    >
      <div className="flex items-center gap-2">
        <span
          className={`rounded px-2 py-0.5 text-xs font-semibold ${columnBadgeClasses(column.position)}`}
        >
          {column.label}
        </span>
        <span className="text-xs text-slate-400">{tasks.length}</span>
      </div>

      <div className="flex flex-col gap-2">
        {tasks.map((task) => {
          const taskAssignee = assignee(task.assigneeId);
          return (
            <TaskCard
              key={task.id}
              task={task}
              assigneeName={taskAssignee?.name}
              assigneeAvatarUrl={taskAssignee?.avatarUrl}
              onOpen={() => onOpenTask(task.key)}
            />
          );
        })}
      </div>
    </div>
  );
}

export default BoardColumn;
