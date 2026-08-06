import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { usePriorityFilter } from "../hooks/usePriorityFilter";
import { useSortOption } from "../hooks/useSortOption";
import { useTasks } from "../hooks/useTasks";
import { useBoardColumns } from "../hooks/useBoardColumns";
import { useBoards } from "../hooks/useBoards";
import PriorityFilter from "../components/PriorityFilter";
import TaskSearchInput from "../components/TaskSearchInput";
import SortSelect from "../components/SortSelect";
import BoardTabs from "../components/BoardTabs";
import KanbanBoard from "../components/KanbanBoard";
import BacklogList from "../components/BacklogList";
import TaskDetailPanel from "../components/TaskDetailPanel";
import CreateTaskModal from "../components/CreateTaskModal";
import { sortTasks } from "../sortTasks";
import { LAST_BOARD_KEY, LAST_WORKSPACE_KEY } from "../routes/boardStorage";

function BoardPage() {
  const { workspaceId, boardId } = useParams<{ workspaceId: string; boardId: string }>();
  const [priorityFilter, setPriorityFilter] = usePriorityFilter();
  const [titleQuery, setTitleQuery] = useState("");
  const [sortOption, setSortOption] = useSortOption();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const boardsQuery = useBoards(workspaceId);
  const columnsQuery = useBoardColumns(boardId);
  const tasksQuery = useTasks(boardId, priorityFilter === "all" ? undefined : priorityFilter);

  useEffect(() => {
    if (workspaceId && boardId) {
      localStorage.setItem(LAST_WORKSPACE_KEY, workspaceId);
      localStorage.setItem(LAST_BOARD_KEY, boardId);
    }
  }, [workspaceId, boardId]);

  const activeBoard = boardsQuery.data?.find((board) => board.id === boardId);
  const selectedTask = tasksQuery.data?.find((task) => task.id === selectedTaskId);
  const filteredTasks = tasksQuery.data?.filter((task) =>
    task.title.toLowerCase().includes(titleQuery.trim().toLowerCase()),
  );
  const sortedTasks = filteredTasks && sortTasks(filteredTasks, sortOption);

  if (!workspaceId || !boardId) {
    return null;
  }

  return (
    <div className="flex flex-col gap-4">
      <BoardTabs workspaceId={workspaceId} activeBoardId={boardId} />

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <PriorityFilter value={priorityFilter} onChange={setPriorityFilter} />
          <TaskSearchInput value={titleQuery} onChange={setTitleQuery} />
          <SortSelect value={sortOption} onChange={setSortOption} />
        </div>
        <button
          type="button"
          className="ml-auto rounded bg-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-60"
          onClick={() => setIsModalOpen(true)}
          disabled={!columnsQuery.data?.length}
        >
          + New task
        </button>
      </div>

      {(tasksQuery.isLoading || columnsQuery.isLoading) && (
        <p className="text-sm text-slate-500">Loading tasks…</p>
      )}
      {(tasksQuery.isError || columnsQuery.isError) && (
        <p className="text-sm text-danger">Failed to load tasks.</p>
      )}
      {sortedTasks && columnsQuery.data && activeBoard?.type === "backlog" && (
        <BacklogList tasks={sortedTasks} onOpenTask={setSelectedTaskId} />
      )}
      {sortedTasks && columnsQuery.data && activeBoard?.type !== "backlog" && (
        <KanbanBoard tasks={sortedTasks} columns={columnsQuery.data} onOpenTask={setSelectedTaskId} />
      )}

      {selectedTask && columnsQuery.data && (
        <TaskDetailPanel
          task={selectedTask}
          columns={columnsQuery.data}
          onClose={() => setSelectedTaskId(null)}
        />
      )}

      {isModalOpen && columnsQuery.data && (
        <CreateTaskModal columns={columnsQuery.data} onClose={() => setIsModalOpen(false)} />
      )}
    </div>
  );
}

export default BoardPage;
