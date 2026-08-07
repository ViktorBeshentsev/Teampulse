import { Navigate } from "react-router-dom";
import { useBoards } from "../hooks/useBoards";
import { useWorkspaces } from "../hooks/useWorkspaces";
import { LAST_BOARD_STORAGE_KEY, LAST_WORKSPACE_STORAGE_KEY } from "./boardStorage";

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
// board and redirects to `/workspace/:workspaceKey/board/:boardName`, the
// board's real, shareable/bookmarkable URL.
function BoardRedirect() {
  const workspacesQuery = useWorkspaces();
  const workspaces = workspacesQuery.data;
  const storedWorkspaceKey = localStorage.getItem(LAST_WORKSPACE_STORAGE_KEY);
  const workspace = workspaces?.find((w) => w.key === storedWorkspaceKey) ?? workspaces?.[0];

  const boardsQuery = useBoards(workspace?.id);
  const boards = boardsQuery.data;
  const storedBoardName = localStorage.getItem(LAST_BOARD_STORAGE_KEY);
  const board = boards?.find((b) => b.name === storedBoardName) ?? boards?.[0];

  if (workspacesQuery.isLoading || (workspace && boardsQuery.isLoading)) {
    return <FullPageSpinner />;
  }

  if (!workspace) {
    return (
      <p className="text-sm text-slate-500">No workspace found. Create a workspace to get started.</p>
    );
  }

  if (!board) {
    return <p className="text-sm text-slate-500">No board found. Create a board to get started.</p>;
  }

  return (
    <Navigate
      to={`/workspace/${encodeURIComponent(workspace.key)}/board/${encodeURIComponent(board.name)}`}
      replace
    />
  );
}

export default BoardRedirect;
