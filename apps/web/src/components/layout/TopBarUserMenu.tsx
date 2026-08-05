import { LogOut } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useCurrentUser, useLogout } from "../../hooks/useAuth";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function TopBarUserMenu() {
  const { data: user } = useCurrentUser();
  const logout = useLogout();
  const navigate = useNavigate();

  if (!user) {
    return null;
  }

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSuccess: () => navigate("/login"),
    });
  };

  return (
    <div className="flex items-center gap-3">
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-light/40 text-xs font-semibold text-primary-dark">
        {initials(user.name)}
      </span>
      <span className="text-sm font-medium text-ink">{user.name}</span>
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
