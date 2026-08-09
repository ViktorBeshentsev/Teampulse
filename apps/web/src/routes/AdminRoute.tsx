import { useEffect } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { useCurrentUser } from "../hooks/useAuth";
import { canManage } from "../lib/roles";
import { showToast } from "../lib/toast";

// Nested inside ProtectedRoute (App.tsx), so a logged-out visitor is already
// redirected to /login before this ever runs — this only needs to guard the
// admin/moderator-only case, redirecting a logged-in regular user back to the
// home page. Moderators can view the panel and invite users to workspaces,
// but AdminPage itself further restricts role changes to admins only.
function AdminRoute() {
  const { data: user } = useCurrentUser();
  const allowed = canManage(user);

  useEffect(() => {
    if (user && !allowed) {
      showToast("Access denied — admin or moderator access required.");
    }
  }, [user, allowed]);

  if (!allowed) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}

export default AdminRoute;
