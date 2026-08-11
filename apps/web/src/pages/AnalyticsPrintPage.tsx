import { useParams } from "react-router-dom";
import { useResolvedWorkspace } from "../hooks/useResolvedWorkspace";
import AnalyticsContent from "../components/analytics/AnalyticsContent";

// A chrome-free render of the Analytics page — no AppShell/sidebar/topbar —
// captured by apps/api's Puppeteer-driven PDF export
// (apps/api/src/analytics/render-pdf.ts) so the exported PDF is a real
// screenshot of the same charts/tables shown on the live page, not a
// hand-built approximation. Still behind ProtectedRoute (see App.tsx), so an
// unauthenticated request redirects to /login instead of leaking data.
function AnalyticsPrintPage() {
  const { workspaceKey } = useParams<{ workspaceKey: string }>();
  const { workspace, isLoading, isError } = useResolvedWorkspace(workspaceKey);

  if (!workspaceKey) {
    return null;
  }

  if (isLoading) {
    return <p className="text-sm text-slate-500">Loading analytics…</p>;
  }

  if (isError || !workspace) {
    return <p className="text-sm text-danger">Workspace not found.</p>;
  }

  return (
    <div className="p-6">
      <h1 className="mb-4 text-lg font-semibold text-ink">Analytics — {workspace.name}</h1>
      <AnalyticsContent workspaceId={workspace.id} printMode />
    </div>
  );
}

export default AnalyticsPrintPage;
