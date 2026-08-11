import { useParams } from "react-router-dom";
import { useResolvedWorkspace } from "../hooks/useResolvedWorkspace";
import AnalyticsContent from "../components/analytics/AnalyticsContent";
import ExportDropdown from "../components/analytics/ExportDropdown";

function AnalyticsPage() {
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
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-ink">Analytics</h1>
        <ExportDropdown workspaceId={workspace.id} />
      </div>

      <AnalyticsContent workspaceId={workspace.id} />
    </div>
  );
}

export default AnalyticsPage;
