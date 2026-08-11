import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { AnalyticsAssigneeBreakdown } from "@teampulse/shared";
import { CHART_AXIS_TEXT_COLOR, CHART_GRID_COLOR, SERIES_COLORS } from "./colors";

interface AssigneeBreakdownChartProps {
  byAssignee: AnalyticsAssigneeBreakdown[];
  fixedWidth?: number;
}

function AssigneeBreakdownChart({ byAssignee, fixedWidth }: AssigneeBreakdownChartProps) {
  const totalTaskCount = byAssignee.reduce((sum, assignee) => sum + assignee.taskCount, 0);
  const totalStoryPoints = byAssignee.reduce((sum, assignee) => sum + assignee.storyPoints, 0);

  const chart = (
    <BarChart
      data={byAssignee}
      // width/height are required whenever a chart isn't wrapped in
      // ResponsiveContainer (fixedWidth mode) — ResponsiveContainer
      // overrides them via cloneElement in the responsive case, so it's
      // safe to always pass a value.
      width={fixedWidth ?? 600}
      height={240}
      margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
    >
      <CartesianGrid vertical={false} stroke={CHART_GRID_COLOR} />
      <XAxis dataKey="assigneeName" tick={{ fill: CHART_AXIS_TEXT_COLOR, fontSize: 12 }} axisLine={{ stroke: CHART_GRID_COLOR }} tickLine={false} />
      <YAxis allowDecimals={false} tick={{ fill: CHART_AXIS_TEXT_COLOR, fontSize: 12 }} axisLine={false} tickLine={false} width={28} />
      <Tooltip />
      <Legend wrapperStyle={{ fontSize: 12, color: CHART_AXIS_TEXT_COLOR }} />
      <Bar dataKey="taskCount" name="Task Count" fill={SERIES_COLORS[0]} radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={!fixedWidth} />
      <Bar dataKey="storyPoints" name="Story Points" fill={SERIES_COLORS[1]} radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={!fixedWidth} />
    </BarChart>
  );

  return (
    <div className="flex flex-col gap-3">
      {fixedWidth ? (
        <div style={{ width: fixedWidth, height: 240 }}>{chart}</div>
      ) : (
        <ResponsiveContainer width="100%" height={240}>
          {chart}
        </ResponsiveContainer>
      )}

      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-400">
            <th className="py-1.5">Assignee</th>
            <th className="py-1.5 text-right">Task Count</th>
            <th className="py-1.5 text-right">Story Points</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {byAssignee.map((assignee) => (
            <tr key={assignee.assigneeId ?? "unassigned"}>
              <td className="py-1.5 text-ink">{assignee.assigneeName}</td>
              <td className="py-1.5 text-right text-slate-700">{assignee.taskCount}</td>
              <td className="py-1.5 text-right text-slate-700">{assignee.storyPoints}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-slate-200 font-semibold text-ink">
            <td className="py-1.5">Total</td>
            <td className="py-1.5 text-right">{totalTaskCount}</td>
            <td className="py-1.5 text-right">{totalStoryPoints}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export default AssigneeBreakdownChart;
