import { useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  defaultDropAnimationSideEffects,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type { DragEndEvent, DragStartEvent, DropAnimation } from "@dnd-kit/core";
import type { BoardColumn as BoardColumnType, Task } from "@teampulse/shared";
import { useUpdateTask } from "../hooks/useTasks";
import { useUsers } from "../hooks/useUsers";
import BoardColumn from "./BoardColumn";
import TaskCard from "./TaskCard";

interface KanbanBoardProps {
  tasks: Task[];
  columns: BoardColumnType[];
  onOpenTask: (taskKey: string) => void;
}

// Fades the overlay ghost out in place on drop, instead of dnd-kit's default
// "fly back to the dragged card's current DOM position" animation. This alone
// doesn't fix the snap-back-then-jump flicker (see applyColumnOverrides below
// for the actual fix) — it only avoids a secondary glitch where the overlay
// clone itself would fly to a stale position.
const dropAnimationConfig: DropAnimation = {
  duration: 200,
  easing: "ease",
  sideEffects: defaultDropAnimationSideEffects({
    styles: { active: { opacity: "0" } },
  }),
};

export function resolveDropColumn(
  event: DragEndEvent,
  validColumnIds: string[],
): { taskId: string; columnId: string } | null {
  const { active, over } = event;
  if (!over) return null;
  const columnId = String(over.id);
  if (!validColumnIds.includes(columnId)) return null;
  const currentColumnId = active.data.current?.columnId as string | undefined;
  if (columnId === currentColumnId) return null;
  return { taskId: String(active.id), columnId };
}

// Applies a local, synchronous column override on top of the (possibly
// not-yet-updated) server-backed tasks. handleDragEnd sets an override in the
// same render as clearing the dragged card's `isDragging` state, so the card
// is already shown in its new column the instant it stops being dimmed —
// no frame where it's back at full opacity in the old column. The override
// for a task is cleared once its mutation settles, once the real (or rolled
// back) columnId is reflected in the query cache.
export function applyColumnOverrides(tasks: Task[], overrides: Record<string, string>): Task[] {
  return tasks.map((task) => (overrides[task.id] ? { ...task, columnId: overrides[task.id] } : task));
}

function KanbanBoard({ tasks, columns, onOpenTask }: KanbanBoardProps) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));
  const [activeId, setActiveId] = useState<string | null>(null);
  const [columnOverrides, setColumnOverrides] = useState<Record<string, string>>({});
  const updateTask = useUpdateTask();
  const usersQuery = useUsers();

  const displayTasks = applyColumnOverrides(tasks, columnOverrides);
  const activeTask = displayTasks.find((task) => task.id === activeId);
  const activeAssignee = usersQuery.data?.find((user) => user.id === activeTask?.assigneeId);
  const columnIds = columns.map((column) => column.id);

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveId(null);
    const result = resolveDropColumn(event, columnIds);
    if (result) {
      const { taskId, columnId } = result;
      setColumnOverrides((prev) => ({ ...prev, [taskId]: columnId }));
      updateTask.mutate(
        { id: taskId, input: { columnId } },
        {
          onSettled: () => {
            setColumnOverrides((prev) => {
              const { [taskId]: _removed, ...rest } = prev;
              return rest;
            });
          },
        },
      );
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
        {columns.map((column) => (
          <BoardColumn
            key={column.id}
            column={column}
            tasks={displayTasks.filter((task) => task.columnId === column.id)}
            onOpenTask={onOpenTask}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={dropAnimationConfig}>
        {activeTask && (
          <TaskCard
            task={activeTask}
            assigneeName={activeAssignee?.name}
            assigneeAvatarUrl={activeAssignee?.avatarUrl}
            onOpen={() => {}}
            isOverlay
          />
        )}
      </DragOverlay>
    </DndContext>
  );
}

export default KanbanBoard;
