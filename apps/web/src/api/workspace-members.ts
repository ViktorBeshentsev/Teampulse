import type { User } from "@teampulse/shared";

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  return res.json();
}

// Non-admin members of a workspace — powers the assignee picker, since a
// task can only be assigned to someone who already has access to its
// workspace, and admins are never assignable. See .claude/docs/api.md's
// workspace-members.ts section.
export function listWorkspaceMembers(workspaceId: string): Promise<User[]> {
  return fetch(`/workspaces/${workspaceId}/members`).then((res) => parseResponse<User[]>(res));
}
