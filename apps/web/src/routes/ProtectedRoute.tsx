import { Navigate, Outlet, useLocation } from "react-router-dom";
import InvitationPromptGate from "../components/InvitationPromptGate";
import { useCurrentUser } from "../hooks/useAuth";

function FullPageSpinner() {
  return (
    <div className="flex h-screen items-center justify-center bg-slate-50">
      <div
        className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent"
        role="status"
        aria-label="Loading"
      />
    </div>
  );
}

function ProtectedRoute() {
  const { data: user, isLoading } = useCurrentUser();
  const location = useLocation();

  if (isLoading) {
    return <FullPageSpinner />;
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return (
    <>
      <InvitationPromptGate />
      <Outlet />
    </>
  );
}

export default ProtectedRoute;
