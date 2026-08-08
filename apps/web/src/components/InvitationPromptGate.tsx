import type { Notification, WorkspaceInvitationNotification } from "@teampulse/shared";
import { useNotifications } from "../hooks/useNotifications";
import InvitationPromptModal from "./InvitationPromptModal";

function isUnpromptedInvitation(notification: Notification): notification is WorkspaceInvitationNotification {
  return notification.type === "workspace_invitation" && notification.promptedAt === null;
}

// Mounted once inside ProtectedRoute.tsx, alongside <Outlet/>, so it's active
// on every authenticated page. Re-derives from the live ["notifications"]
// query on every render rather than tracking a local queue, so accepting or
// deferring the shown invitation naturally advances to the next unprompted
// one (if any) once the query is invalidated.
function InvitationPromptGate() {
  const { data: notifications } = useNotifications();
  const pending = notifications?.find(isUnpromptedInvitation);

  if (!pending) {
    return null;
  }

  return <InvitationPromptModal notification={pending} />;
}

export default InvitationPromptGate;
