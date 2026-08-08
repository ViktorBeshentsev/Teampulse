import { Bell, LogOut, ShieldCheck } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useCurrentUser, useLogout } from "../../hooks/useAuth";
import { useNotifications } from "../../hooks/useNotifications";
import { canManage } from "../../lib/roles";
import Avatar from "../Avatar";

// Anything above 99 collapses to "99+" per the product spec, rather than
// growing the badge unbounded.
function formatBadgeCount(count: number): string {
  return count > 99 ? "99+" : String(count);
}

function TopBarUserMenu() {
  const { data: user } = useCurrentUser();
  const logout = useLogout();
  const navigate = useNavigate();
  const notificationsQuery = useNotifications();

  if (!user) {
    return null;
  }

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSuccess: () => navigate("/login"),
    });
  };

  const goToProfile = () => navigate(`/profile/${encodeURIComponent(user.name.replace(/\s+/g, ""))}`);

  const unreadCount = notificationsQuery.data?.length ?? 0;

  return (
    <div className="flex items-center gap-3">
      <button type="button" onClick={goToProfile} className="flex items-center gap-3 hover:opacity-80">
        <Avatar name={user.name} avatarUrl={user.avatarUrl} className="h-8 w-8 text-xs" />
        <span className="text-sm font-medium text-ink">{user.name}</span>
      </button>
      <button
        type="button"
        aria-label="Notifications"
        className="relative rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-ink"
        onClick={() => navigate("/notifications")}
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none text-white">
            {formatBadgeCount(unreadCount)}
          </span>
        )}
      </button>
      {canManage(user) && (
        <button
          type="button"
          aria-label="Admin panel"
          className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-ink"
          onClick={() => navigate("/admin")}
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        aria-label="Log out"
        className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-danger"
        onClick={handleLogout}
        disabled={logout.isPending}
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export default TopBarUserMenu;
