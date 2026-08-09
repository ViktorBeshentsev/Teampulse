import { useState } from "react";
import type { User } from "@teampulse/shared";
import { useInviteToWorkspace, useRevokeWorkspaceAccess, useUserWorkspaces } from "../hooks/useInvitations";
import { useWorkspaces } from "../hooks/useWorkspaces";
import { showToast } from "../lib/toast";
import Modal from "./Modal";

interface ManageWorkspaceAccessModalProps {
  user: User;
  onClose: () => void;
}

// Reached from AdminPage's per-user "Manage access" button (admin and
// moderator both — see .claude/docs/web.md's Admin panel section).
// Membership grants hard access to a workspace's boards/tasks/notes, so
// this is the primary way a regular user gets into a workspace short of
// being assigned a ticket in it. `useWorkspaces()` is already scoped to
// whatever the caller themselves can reach (an admin sees every workspace,
// a moderator only their own memberships — see .claude/docs/api.md's
// Authorization section), so a moderator can only ever offer or revoke
// access to workspaces they're themselves in.
function ManageWorkspaceAccessModal({ user, onClose }: ManageWorkspaceAccessModalProps) {
  const workspacesQuery = useWorkspaces();
  const userWorkspacesQuery = useUserWorkspaces(user.id);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [inviteErrors, setInviteErrors] = useState<Record<string, string>>({});
  const [isSending, setIsSending] = useState(false);
  const inviteToWorkspace = useInviteToWorkspace();
  const revokeAccess = useRevokeWorkspaceAccess();

  const memberWorkspaceIds = new Set(userWorkspacesQuery.data?.map((workspace) => workspace.id));

  function toggle(workspaceId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(workspaceId)) {
        next.delete(workspaceId);
      } else {
        next.add(workspaceId);
      }
      return next;
    });
  }

  async function handleSend() {
    setIsSending(true);
    const failures: Record<string, string> = {};
    for (const workspaceId of selectedIds) {
      try {
        await inviteToWorkspace.mutateAsync({ workspaceId, input: { userId: user.id } });
      } catch {
        failures[workspaceId] = "Already a member, or already invited.";
      }
    }
    setIsSending(false);
    if (Object.keys(failures).length === 0) {
      showToast("Invites sent successfully.");
      onClose();
      return;
    }
    setInviteErrors(failures);
    setSelectedIds(new Set());
  }

  return (
    <Modal onClose={onClose}>
      <div className="flex w-96 flex-col gap-3">
        <h2 className="text-lg font-semibold text-ink">Manage access for {user.name}</h2>

        {(workspacesQuery.isLoading || userWorkspacesQuery.isLoading) && (
          <p className="text-sm text-slate-500">Loading workspaces…</p>
        )}

        {workspacesQuery.data && (
          <div className="flex max-h-80 flex-col divide-y divide-slate-200 overflow-y-auto rounded border border-slate-200">
            {workspacesQuery.data.length === 0 && (
              <p className="px-3 py-2 text-sm text-slate-500">No workspaces available.</p>
            )}
            {workspacesQuery.data.map((workspace) => {
              const isMember = memberWorkspaceIds.has(workspace.id);
              return (
                <div key={workspace.id} className="flex flex-col gap-1 px-3 py-2">
                  <div className="flex items-center gap-2">
                    {isMember ? (
                      <>
                        <span className="flex-1 truncate text-sm text-ink">{workspace.name}</span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                          Member
                        </span>
                        <button
                          type="button"
                          className="rounded px-2 py-1 text-sm font-medium text-danger hover:bg-slate-100 disabled:opacity-60"
                          onClick={() => revokeAccess.mutate({ workspaceId: workspace.id, userId: user.id })}
                          disabled={revokeAccess.isPending}
                        >
                          Revoke
                        </button>
                      </>
                    ) : (
                      <label className="flex flex-1 items-center gap-2 text-sm text-ink">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(workspace.id)}
                          onChange={() => toggle(workspace.id)}
                        />
                        {workspace.name}
                      </label>
                    )}
                  </div>
                  {inviteErrors[workspace.id] && (
                    <p className="text-xs text-danger">{inviteErrors[workspace.id]}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-2 flex justify-end gap-2">
          <button
            type="button"
            className="rounded px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100"
            onClick={onClose}
          >
            Close
          </button>
          <button
            type="button"
            className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
            onClick={handleSend}
            disabled={selectedIds.size === 0 || isSending}
          >
            {isSending ? "Sending…" : "Send invites"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default ManageWorkspaceAccessModal;
