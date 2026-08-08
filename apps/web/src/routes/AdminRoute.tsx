import { Navigate, Outlet } from "react-router-dom";
import { useCurrentUser } from "../hooks/useAuth";
import { canManage } from "../lib/roles";

// Nested inside ProtectedRoute (App.tsx), so a logged-out visitor is already
// redirected to /login before this ever runs — this only needs to guard the
// admin/moderator-only case, redirecting a logged-in regular user back to the
// home page. Moderators can view the panel and invite users to workspaces,
// but AdminPage itself further restricts role changes to admins only.
function AdminRoute() {
  const { data: user } = useCurrentUser();

  if (!canManage(user)) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}

export default AdminRoute;
