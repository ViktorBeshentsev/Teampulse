import { useQuery } from "@tanstack/react-query";
import { listWorkspaceMembers } from "../api/workspace-members";

// Powers every assignee picker (TaskDetailPanel/CreateTaskModal/
// CreateSubtaskModal) — only real, non-admin members of the task's own
// workspace are ever offered, since GET /workspaces/:id/members excludes
// admins server-side.
export function useWorkspaceMembers(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ["workspaces", workspaceId ?? "none", "members"],
    queryFn: () => listWorkspaceMembers(workspaceId as string),
    enabled: Boolean(workspaceId),
  });
}
