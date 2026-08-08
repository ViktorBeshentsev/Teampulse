import type { InviteToWorkspaceInput, Workspace } from "@teampulse/shared";

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export function inviteToWorkspace(workspaceId: string, input: InviteToWorkspaceInput): Promise<void> {
  return fetch(`/workspaces/${workspaceId}/invitations`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }).then((res) => parseResponse<void>(res));
}

export function acceptInvitation(id: string): Promise<void> {
  return fetch(`/invitations/${id}/accept`, { method: "POST" }).then((res) => parseResponse<void>(res));
}

export function deferInvitation(id: string): Promise<void> {
  return fetch(`/invitations/${id}/defer`, { method: "POST" }).then((res) => parseResponse<void>(res));
}

// The workspaces `userId` is a member of, scoped to whatever the caller
// (admin/moderator) can themselves reach — see .claude/docs/api.md's
// workspace-members.ts section.
export function getUserWorkspaces(userId: string): Promise<Workspace[]> {
  return fetch(`/users/${userId}/workspaces`).then((res) => parseResponse<Workspace[]>(res));
}

export function revokeWorkspaceAccess(workspaceId: string, userId: string): Promise<void> {
  return fetch(`/workspaces/${workspaceId}/members/${userId}`, { method: "DELETE" }).then((res) =>
    parseResponse<void>(res),
  );
}
