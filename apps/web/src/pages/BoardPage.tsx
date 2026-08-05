import { useState } from "react";
import { usePriorityFilter } from "../hooks/usePriorityFilter";
import { useTasks } from "../hooks/useTasks";
import PriorityFilter from "../components/PriorityFilter";
import KanbanBoard from "../components/KanbanBoard";
import TaskDetailPanel from "../components/TaskDetailPanel";
import CreateTaskModal from "../components/CreateTaskModal";
import { useUsers } from "../hooks/useUsers";

function BoardPage() {
  const [priorityFilter, setPriorityFilter] = usePriorityFilter();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const tasksQuery = useTasks(undefined, priorityFilter === "all" ? undefined : priorityFilter);
  const usersQuery = useUsers();

  const selectedTask = tasksQuery.data?.find((task) => task.id === selectedTaskId);
  const selectedTaskAssigneeName = usersQuery.data?.find(
    (user) => user.id === selectedTask?.assigneeId,
  )?.name;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <PriorityFilter value={priorityFilter} onChange={setPriorityFilter} />
        <button
          type="button"
          className="ml-auto rounded bg-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-dark"
          onClick={() => setIsModalOpen(true)}
        >
          + New task
        </button>
      </div>

      {tasksQuery.isLoading && <p className="text-sm text-slate-500">Loading tasks…</p>}
      {tasksQuery.isError && <p className="text-sm text-danger">Failed to load tasks.</p>}
      {tasksQuery.data && <KanbanBoard tasks={tasksQuery.data} onOpenTask={setSelectedTaskId} />}

      {selectedTask && (
        <TaskDetailPanel
          task={selectedTask}
          assigneeName={selectedTaskAssigneeName}
          onClose={() => setSelectedTaskId(null)}
        />
      )}

      {isModalOpen && <CreateTaskModal onClose={() => setIsModalOpen(false)} />}
    </div>
  );
}

export default BoardPage;
