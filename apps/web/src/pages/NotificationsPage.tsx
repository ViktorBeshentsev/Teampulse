import { Link } from "react-router-dom";
import type { Notification } from "@teampulse/shared";
import { useAcceptInvitation } from "../hooks/useInvitations";
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications } from "../hooks/useNotifications";

function NotificationRow({ notification }: { notification: Notification }) {
  const acceptInvitation = useAcceptInvitation();
  const markRead = useMarkNotificationRead();

  if (notification.type === "workspace_invitation") {
    return (
      <div className="flex items-center gap-3 px-3 py-2.5">
        <p className="flex-1 text-sm text-ink">
          Invited to <span className="font-medium">{notification.workspaceName}</span>
          {notification.invitedByName ? ` by ${notification.invitedByName}` : ""}
        </p>
        <button
          type="button"
          className="rounded px-2 py-1 text-sm font-medium text-primary hover:bg-slate-100 disabled:opacity-60"
          onClick={() => acceptInvitation.mutate(notification.invitationId)}
          disabled={acceptInvitation.isPending}
        >
          Accept
        </button>
        <button
          type="button"
          className="rounded px-2 py-1 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-60"
          onClick={() => markRead.mutate(notification.id)}
          disabled={markRead.isPending}
        >
          Dismiss
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <Link to={`/task/${notification.taskId}`} className="flex-1 truncate text-sm text-ink hover:underline">
        Assigned to <span className="font-semibold">{notification.taskKey}</span> {notification.taskTitle}
      </Link>
      <button
        type="button"
        className="rounded px-2 py-1 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-60"
        onClick={() => markRead.mutate(notification.id)}
        disabled={markRead.isPending}
      >
        Dismiss
      </button>
    </div>
  );
}

// /notifications — reachable by any authenticated user (see the bell icon in
// TopBarUserMenu.tsx). Lists every unread notification returned by GET
// /notifications: pending workspace invitations (Accept resolves them the
// same way the first-login prompt does; Dismiss is the real decline — see
// PATCH /notifications/:id/read in apps/api's notifications route) and
// task-assignment notices linking to the generic /task/:taskId redirect.
function NotificationsPage() {
  const notificationsQuery = useNotifications();
  const markAllRead = useMarkAllNotificationsRead();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-ink">Notifications</h1>
        {notificationsQuery.data && notificationsQuery.data.length > 0 && (
          <button
            type="button"
            className="rounded px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-60"
            onClick={() => markAllRead.mutate()}
            disabled={markAllRead.isPending}
          >
            Mark all as read
          </button>
        )}
      </div>

      {notificationsQuery.isLoading && <p className="text-sm text-slate-500">Loading notifications…</p>}
      {notificationsQuery.isError && <p className="text-sm text-danger">Failed to load notifications.</p>}
      {notificationsQuery.data?.length === 0 && <p className="text-sm text-slate-500">You're all caught up.</p>}

      {notificationsQuery.data && notificationsQuery.data.length > 0 && (
        <div className="flex flex-col divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {notificationsQuery.data.map((notification) => (
            <NotificationRow key={notification.id} notification={notification} />
          ))}
        </div>
      )}
    </div>
  );
}

export default NotificationsPage;
