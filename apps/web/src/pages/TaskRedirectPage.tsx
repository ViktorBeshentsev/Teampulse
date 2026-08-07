import { Navigate, useParams } from "react-router-dom";
import { useTask, useTaskBoard } from "../hooks/useTasks";
import { useWorkspaces } from "../hooks/useWorkspaces";

// A generic "I have a task id but not its board" redirect — used by the
// Epic detail page's linked-task list and a subtask's "belongs to" link,
// neither of which already knows which board the target task lives on
// (it may not even be the current one, e.g. after an independent move).
// Resolves the task, its Board (via useTaskBoard, GET /tasks/:id/board),
// and its Workspace, then redirects to the canonical
// /workspace/:workspaceKey/board/:boardName/ticket/:ticketKey URL.
function TaskRedirectPage() {
  const { taskId } = useParams<{ taskId: string }>();
  const taskQuery = useTask(taskId);
  const task = taskQuery.data;
  const boardQuery = useTaskBoard(taskId);
  const board = boardQuery.data;
  const workspacesQuery = useWorkspaces();
  const workspace = workspacesQuery.data?.find((w) => w.id === task?.workspaceId);

  if (!taskId) {
    return null;
  }

  const isLoading =
    taskQuery.isLoading ||
    (Boolean(task) && (boardQuery.isLoading || workspacesQuery.isLoading));
  if (isLoading) {
    return <p className="text-sm text-slate-500">Loading task…</p>;
  }

  const notFound =
    taskQuery.isError || !task || boardQuery.isError || !board || !workspace;
  if (notFound) {
    return <p className="text-sm text-danger">Task not found.</p>;
  }

  return (
    <Navigate
      to={`/workspace/${encodeURIComponent(workspace.key)}/board/${encodeURIComponent(board.name)}/ticket/${encodeURIComponent(task.key)}`}
      replace
    />
  );
}

export default TaskRedirectPage;
