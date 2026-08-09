import { useState } from "react";
import { USER_ROLES } from "@teampulse/shared";
import type { User, UserRole } from "@teampulse/shared";
import Avatar from "../components/Avatar";
import ManageWorkspaceAccessModal from "../components/ManageWorkspaceAccessModal";
import { useCurrentUser } from "../hooks/useAuth";
import { useUpdateUserRole, useUsers } from "../hooks/useUsers";
import { isAdmin } from "../lib/roles";

function matchesQuery(user: User, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return true;
  }
  return [user.name, user.email, user.id].some((field) => field.toLowerCase().includes(needle));
}

// /admin — reachable by admin and moderator (see routes/AdminRoute.tsx and
// the "Admin panel" link in TopBarUserMenu.tsx). Only an admin can change
// roles here (mirroring requireRole(userRepository, "admin") server-side on
// PATCH /users/:id/role) — a moderator gets a read-only view. Admins are
// hidden from a moderator's view entirely (there's nothing a moderator can
// do to/with an admin account here), and an admin's own role is locked once
// granted — the select never renders for an admin-role row, including your
// own, matching the server's own "can't touch another admin's role" rule.
function AdminPage() {
  const { data: currentUser } = useCurrentUser();
  const usersQuery = useUsers();
  const updateUserRole = useUpdateUserRole();
  const [query, setQuery] = useState("");
  const [managingUser, setManagingUser] = useState<User | null>(null);
  const viewerIsAdmin = isAdmin(currentUser);

  const visibleUsers = viewerIsAdmin ? usersQuery.data : usersQuery.data?.filter((user) => user.role !== "admin");
  const filteredUsers = visibleUsers?.filter((user) => matchesQuery(user, query));

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold text-ink">Admin panel</h1>

      <input
        type="text"
        aria-label="Search users"
        placeholder="Search by name, email, or id…"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className="w-full max-w-sm rounded border border-slate-300 bg-white px-3 py-1.5 text-sm text-ink focus:border-primary focus:outline-none"
      />

      {usersQuery.isLoading && <p className="text-sm text-slate-500">Loading users…</p>}
      {usersQuery.isError && <p className="text-sm text-danger">Failed to load users.</p>}

      {filteredUsers && (
        <div className="flex flex-col divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {filteredUsers.map((user) => {
            const canEditThisRole = viewerIsAdmin && user.role !== "admin";
            return (
              <div key={user.id} className="flex items-center gap-3 px-3 py-2.5">
                <Avatar name={user.name} avatarUrl={user.avatarUrl} className="h-8 w-8 text-xs" />
                <div className="flex flex-1 flex-col truncate">
                  <span className="truncate text-sm font-medium text-ink">{user.name}</span>
                  <span className="truncate text-xs text-slate-500">{user.email}</span>
                </div>
                {canEditThisRole ? (
                  <select
                    aria-label={`Role for ${user.name}`}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-sm text-ink disabled:cursor-not-allowed disabled:opacity-50"
                    value={user.role}
                    disabled={updateUserRole.isPending}
                    onChange={(event) =>
                      updateUserRole.mutate({ id: user.id, input: { role: event.target.value as UserRole } })
                    }
                  >
                    {USER_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-sm text-slate-500">{user.role}</span>
                )}
                {user.role !== "admin" && (
                  <button
                    type="button"
                    className="rounded px-2 py-1 text-sm font-medium text-primary hover:bg-slate-100"
                    onClick={() => setManagingUser(user)}
                  >
                    Manage access
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {managingUser && <ManageWorkspaceAccessModal user={managingUser} onClose={() => setManagingUser(null)} />}
    </div>
  );
}

export default AdminPage;
