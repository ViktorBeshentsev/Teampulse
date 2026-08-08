import type { WorkspaceInvitationNotification } from "@teampulse/shared";
import { useAcceptInvitation, useDeferInvitation } from "../hooks/useInvitations";

interface InvitationPromptModalProps {
  notification: WorkspaceInvitationNotification;
}

// Deliberately NOT built on the reusable Modal.tsx, which supports Escape/
// click-outside dismiss — this prompt only has two explicit outcomes
// (Accept / Not now), so there's no "closed without deciding" case to
// reconcile against promptedAt.
function InvitationPromptModal({ notification }: InvitationPromptModalProps) {
  const acceptInvitation = useAcceptInvitation();
  const deferInvitation = useDeferInvitation();
  const isPending = acceptInvitation.isPending || deferInvitation.isPending;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
      <div className="w-80 rounded-lg bg-white p-6 shadow-xl">
        <h2 className="text-lg font-semibold text-ink">You've been invited</h2>
        <p className="mt-2 text-sm text-slate-600">
          {notification.invitedByName ? `${notification.invitedByName} invited you` : "You were invited"} to join{" "}
          <span className="font-medium text-ink">{notification.workspaceName}</span>.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            className="rounded px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-60"
            disabled={isPending}
            onClick={() => deferInvitation.mutate(notification.invitationId)}
          >
            Not now
          </button>
          <button
            type="button"
            className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
            disabled={isPending}
            onClick={() => acceptInvitation.mutate(notification.invitationId)}
          >
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}

export default InvitationPromptModal;
