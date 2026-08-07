import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { usePriorityFilter } from "../hooks/usePriorityFilter";
import { useSortOption } from "../hooks/useSortOption";
import { useTasks } from "../hooks/useTasks";
import { useBoardColumns } from "../hooks/useBoardColumns";
import { useResolvedBoard } from "../hooks/useResolvedBoard";
import PriorityFilter from "../components/PriorityFilter";
import TaskSearchInput from "../components/TaskSearchInput";
import SortSelect from "../components/SortSelect";
import BoardTabs from "../components/BoardTabs";
import KanbanBoard from "../components/KanbanBoard";
import BacklogList from "../components/BacklogList";
import CreateTaskModal from "../components/CreateTaskModal";
import SprintHeader from "../components/SprintHeader";
import { sortTasks } from "../sortTasks";
import { LAST_BOARD_STORAGE_KEY, LAST_WORKSPACE_STORAGE_KEY } from "../routes/boardStorage";

function BoardPage() {
  const { workspaceKey, boardName } = useParams<{ workspaceKey: string; boardName: string }>();
  const navigate = useNavigate();
  const [priorityFilter, setPriorityFilter] = usePriorityFilter();
  const [titleQuery, setTitleQuery] = useState("");
  const [sortOption, setSortOption] = useSortOption();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { workspace, board, isLoading: isResolving, isError: resolveError } = useResolvedBoard(
    workspaceKey,
    boardName,
  );
  const columnsQuery = useBoardColumns(board?.id);
  const tasksQuery = useTasks(board?.id, priorityFilter === "all" ? undefined : priorityFilter);

  useEffect(() => {
    if (workspace && board) {
      localStorage.setItem(LAST_WORKSPACE_STORAGE_KEY, workspace.key);
      localStorage.setItem(LAST_BOARD_STORAGE_KEY, board.name);
    }
  }, [workspace, board]);

  const filteredTasks = tasksQuery.data?.filter((task) =>
    task.title.toLowerCase().includes(titleQuery.trim().toLowerCase()),
  );
  const sortedTasks = filteredTasks && sortTasks(filteredTasks, sortOption);

  if (!workspaceKey || !boardName) {
    return null;
  }

  if (isResolving) {
    return <p className="text-sm text-slate-500">Loading board…</p>;
  }

  if (resolveError || !workspace || !board) {
    return <p className="text-sm text-danger">Board not found.</p>;
  }

  const openTicket = (taskKey: string) =>
    navigate(
      `/workspace/${encodeURIComponent(workspace.key)}/board/${encodeURIComponent(board.name)}/ticket/${encodeURIComponent(taskKey)}`,
    );

  return (
    <div className="flex flex-col gap-4">
      {board.type === "sprint" ? (
        <SprintHeader board={board} />
      ) : board.type === "backlog" ? (
        <h1 className="text-lg font-semibold text-ink">Backlog</h1>
      ) : (
        <BoardTabs workspaceId={workspace.id} workspaceKey={workspace.key} activeBoardId={board.id} />
      )}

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
      {sortedTasks && columnsQuery.data && board.type === "backlog" && (
        <BacklogList tasks={sortedTasks} onOpenTask={openTicket} />
      )}
      {sortedTasks && columnsQuery.data && board.type !== "backlog" && (
        <KanbanBoard tasks={sortedTasks} columns={columnsQuery.data} onOpenTask={openTicket} />
      )}

      {isModalOpen && columnsQuery.data && (
        <CreateTaskModal columns={columnsQuery.data} onClose={() => setIsModalOpen(false)} />
      )}
    </div>
  );
}

export default BoardPage;
