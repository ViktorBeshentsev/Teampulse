import { useAnalytics } from "../../hooks/useAnalytics";
import AssigneeBreakdownChart from "./AssigneeBreakdownChart";
import LeadTimeStatCard from "./LeadTimeStatCard";
import SprintTrendChart from "./SprintTrendChart";
import StatusBarChart from "./StatusBarChart";

interface AnalyticsContentProps {
  workspaceId: string;
  // Puppeteer capture mode (see apps/web's AnalyticsPrintPage) — charts use a
  // fixed pixel width instead of ResponsiveContainer's percentage sizing
  // (deterministic, no ResizeObserver race) and skip entry animations, and a
  // hidden marker is rendered once loaded for render-pdf.ts to wait on.
  printMode?: boolean;
}

const PRINT_CHART_WIDTH = 920;

function AnalyticsContent({ workspaceId, printMode }: AnalyticsContentProps) {
  const analyticsQuery = useAnalytics(workspaceId);

  if (analyticsQuery.isLoading) {
    return <p className="text-sm text-slate-500">Loading analytics…</p>;
  }

  if (analyticsQuery.isError || !analyticsQuery.data) {
    return <p className="text-sm text-danger">Failed to load analytics.</p>;
  }

  const data = analyticsQuery.data;
  const fixedWidth = printMode ? PRINT_CHART_WIDTH : undefined;

  return (
    <div className="flex flex-col gap-6">
      {printMode && <div data-analytics-print-ready="true" className="hidden" />}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <LeadTimeStatCard leadTime={data.leadTime} />
        <div className="flex flex-col justify-center gap-1 rounded-lg border border-slate-200 bg-white p-4">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Total Tasks</span>
          <span className="text-2xl font-semibold text-ink">
            {data.statusCounts.reduce((sum, status) => sum + status.taskCount, 0)}
          </span>
        </div>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-ink">Tasks by status</h2>
        <StatusBarChart statusCounts={data.statusCounts} fixedWidth={fixedWidth} />
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-ink">Tasks and story points by assignee</h2>
        <AssigneeBreakdownChart byAssignee={data.byAssignee} fixedWidth={fixedWidth} />
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-ink">Story points per sprint</h2>
        {data.sprintPoints.length === 0 ? (
          <p className="text-sm text-slate-500">No sprints yet.</p>
        ) : (
          <SprintTrendChart sprintPoints={data.sprintPoints} fixedWidth={fixedWidth} />
        )}
      </section>
    </div>
  );
}

export default AnalyticsContent;
