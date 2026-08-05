import { useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type { DragEndEvent, DragStartEvent } from "@dnd-kit/core";
import { TASK_STATUSES } from "@teampulse/shared";
import type { Task, TaskStatus } from "@teampulse/shared";
import { useUpdateTask } from "../hooks/useTasks";
import { useUsers } from "../hooks/useUsers";
import BoardColumn from "./BoardColumn";
import TaskCard from "./TaskCard";

interface KanbanBoardProps {
  tasks: Task[];
  onOpenTask: (id: string) => void;
}

export function resolveDropStatus(event: DragEndEvent): { taskId: string; status: TaskStatus } | null {
  const { active, over } = event;
  if (!over) return null;
  const status = over.id as string;
  if (!TASK_STATUSES.includes(status as TaskStatus)) return null;
  const currentStatus = active.data.current?.status as TaskStatus | undefined;
  if (status === currentStatus) return null;
  return { taskId: String(active.id), status: status as TaskStatus };
}

function KanbanBoard({ tasks, onOpenTask }: KanbanBoardProps) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));
  const [activeId, setActiveId] = useState<string | null>(null);
  const updateTask = useUpdateTask();
  const usersQuery = useUsers();

  const activeTask = tasks.find((task) => task.id === activeId);
  const activeAssigneeName = usersQuery.data?.find((user) => user.id === activeTask?.assigneeId)?.name;

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveId(null);
    const result = resolveDropStatus(event);
    if (result) {
      updateTask.mutate({ id: result.taskId, input: { status: result.status } });
    }
  };

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      <div className="flex gap-4 overflow-x-auto pb-2">
        {TASK_STATUSES.map((status) => (
          <BoardColumn
            key={status}
            status={status}
            tasks={tasks.filter((task) => task.status === status)}
            onOpenTask={onOpenTask}
          />
        ))}
      </div>
      <DragOverlay>
        {activeTask && (
          <TaskCard task={activeTask} assigneeName={activeAssigneeName} onOpen={() => {}} isOverlay />
        )}
      </DragOverlay>
    </DndContext>
  );
}

export default KanbanBoard;
