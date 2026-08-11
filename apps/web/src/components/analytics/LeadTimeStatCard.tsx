import type { AnalyticsLeadTime } from "@teampulse/shared";

interface LeadTimeStatCardProps {
  leadTime: AnalyticsLeadTime;
}

function LeadTimeStatCard({ leadTime }: LeadTimeStatCardProps) {
  const value = leadTime.averageLeadTimeHours == null ? "N/A" : `${leadTime.averageLeadTimeHours.toFixed(1)}h`;

  return (
    <div className="flex flex-col gap-1 rounded-lg border border-slate-200 bg-white p-4">
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
        Avg. lead time (To Do → Done)
      </span>
      <span className="text-2xl font-semibold text-ink">{value}</span>
      <span className="text-xs text-slate-500">
        {leadTime.sampleSize} task{leadTime.sampleSize === 1 ? "" : "s"} completed
      </span>
    </div>
  );
}

export default LeadTimeStatCard;
