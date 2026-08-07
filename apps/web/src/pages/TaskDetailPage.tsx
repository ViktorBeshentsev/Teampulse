import { useNavigate, useParams } from "react-router-dom";
import { useTask, useTaskByKey } from "../hooks/useTasks";
import { useBoardColumns } from "../hooks/useBoardColumns";
import { useResolvedBoard } from "../hooks/useResolvedBoard";
import TaskDetailPanel from "../components/TaskDetailPanel";

function TaskDetailPage() {
  const { workspaceKey, boardName, ticketKey } = useParams<{
    workspaceKey: string;
    boardName: string;
    ticketKey: string;
  }>();
  const navigate = useNavigate();
  const {
    board,
    isLoading: isResolvingBoard,
    isError: boardResolveError,
  } = useResolvedBoard(workspaceKey, boardName);
  const ticketQuery = useTaskByKey(ticketKey);
  const resolvedTaskId = ticketQuery.data?.id;
  const taskQuery = useTask(resolvedTaskId);
  const columnsQuery = useBoardColumns(board?.id);

  if (!workspaceKey || !boardName || !ticketKey) {
    return null;
  }

  // Built from the raw URL params, not the resolved objects — this stays
  // correct even when only the ticket fails to resolve, since the board
  // segments are still exactly what's already in the URL.
  const backToBoard = () =>
    navigate(`/workspace/${encodeURIComponent(workspaceKey)}/board/${encodeURIComponent(boardName)}`);

  const isLoading =
    isResolvingBoard ||
    ticketQuery.isLoading ||
    (Boolean(resolvedTaskId) && (taskQuery.isLoading || columnsQuery.isLoading));
  if (isLoading) {
    return <p className="text-sm text-slate-500">Loading task…</p>;
  }

  const notFound =
    boardResolveError ||
    !board ||
    ticketQuery.isError ||
    !ticketQuery.data ||
    taskQuery.isError ||
    !taskQuery.data ||
    !columnsQuery.data;
  if (notFound) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-danger">Task not found.</p>
        <button
          type="button"
          className="self-start text-sm text-primary hover:underline"
          onClick={backToBoard}
        >
          Back to board
        </button>
      </div>
    );
  }

  return (
    <TaskDetailPanel
      task={taskQuery.data}
      columns={columnsQuery.data}
      board={board}
      workspaceKey={workspaceKey}
      onBack={backToBoard}
    />
  );
}

export default TaskDetailPage;
