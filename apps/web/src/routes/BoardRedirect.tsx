import { Navigate } from "react-router-dom";
import { useBoards } from "../hooks/useBoards";
import { useWorkspaces } from "../hooks/useWorkspaces";
import { LAST_BOARD_KEY, LAST_WORKSPACE_KEY } from "./boardStorage";

function FullPageSpinner() {
  return (
    <div className="flex h-full items-center justify-center">
      <div
        className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent"
        role="status"
        aria-label="Loading"
      />
    </div>
  );
}

// The `/` route: resolves the last-viewed (or first available) workspace and
// board and redirects to `/w/:workspaceId/b/:boardId`, the board's real,
// shareable/bookmarkable URL.
function BoardRedirect() {
  const workspacesQuery = useWorkspaces();
  const workspaces = workspacesQuery.data;
  const storedWorkspaceId = localStorage.getItem(LAST_WORKSPACE_KEY);
  const workspaceId = workspaces?.find((w) => w.id === storedWorkspaceId)?.id ?? workspaces?.[0]?.id;

  const boardsQuery = useBoards(workspaceId);
  const boards = boardsQuery.data;
  const storedBoardId = localStorage.getItem(LAST_BOARD_KEY);
  const boardId = boards?.find((b) => b.id === storedBoardId)?.id ?? boards?.[0]?.id;

  if (workspacesQuery.isLoading || (workspaceId && boardsQuery.isLoading)) {
    return <FullPageSpinner />;
  }

  if (!workspaceId) {
    return (
      <p className="text-sm text-slate-500">No workspace found. Create a workspace to get started.</p>
    );
  }

  if (!boardId) {
    return <p className="text-sm text-slate-500">No board found. Create a board to get started.</p>;
  }

  return <Navigate to={`/w/${workspaceId}/b/${boardId}`} replace />;
}

export default BoardRedirect;
