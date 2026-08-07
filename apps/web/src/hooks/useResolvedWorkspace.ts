import { useWorkspaces } from "./useWorkspaces";

// Resolves a workspace's human-readable URL key to the real Workspace object
// — the Epics/Sprints pages need just this (no board involved), unlike
// useResolvedBoard which additionally resolves a board by name within it.
// Workspaces are a small, already-fully-fetched list (Sidebar loads them
// unconditionally today), so this adds no extra request.
export function useResolvedWorkspace(workspaceKey?: string) {
  const workspacesQuery = useWorkspaces();
  const workspace = workspacesQuery.data?.find((w) => w.key === workspaceKey);

  const isLoading = workspacesQuery.isLoading;
  const notFound = workspacesQuery.data !== undefined && !workspace;
  const isError = workspacesQuery.isError || notFound;

  return { workspace, isLoading, isError };
}
