import { useBoards } from "./useBoards";
import { useWorkspaces } from "./useWorkspaces";

// Resolves the human-readable URL segments (a workspace's key, a board's
// name) to the real Workspace/Board objects — both BoardPage and
// TaskDetailPage need this same lookup, so it lives in one place. Workspaces
// and a workspace's boards are both small, already-fully-fetched lists
// (Sidebar/BoardTabs load them unconditionally today), so resolving by
// .key/.name against that same cached data adds no extra request.
export function useResolvedBoard(workspaceKey?: string, boardName?: string) {
  const workspacesQuery = useWorkspaces();
  const workspace = workspacesQuery.data?.find((w) => w.key === workspaceKey);

  const boardsQuery = useBoards(workspace?.id);
  const board = boardsQuery.data?.find((b) => b.name === boardName);

  const isLoading = workspacesQuery.isLoading || (Boolean(workspace) && boardsQuery.isLoading);
  const notFound =
    (workspacesQuery.data !== undefined && !workspace) ||
    (boardsQuery.data !== undefined && !board);
  const isError = workspacesQuery.isError || boardsQuery.isError || notFound;

  return { workspace, board, isLoading, isError };
}
