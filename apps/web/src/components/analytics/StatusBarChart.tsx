import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { AnalyticsStatusCount } from "@teampulse/shared";
import { CHART_AXIS_TEXT_COLOR, CHART_GRID_COLOR, STATUS_COLORS } from "./colors";

interface StatusBarChartProps {
  statusCounts: AnalyticsStatusCount[];
  // Fixed pixel width instead of ResponsiveContainer's percentage sizing —
  // deterministic for Puppeteer's PDF capture, which races a ResizeObserver
  // otherwise. Undefined (the default, live page) keeps the responsive fill.
  fixedWidth?: number;
}

// Each bar is a distinct status identity (not a ranked magnitude), so every
// bar gets its own fixed categorical color via <Cell> rather than one flat
// series color.
function StatusBarChart({ statusCounts, fixedWidth }: StatusBarChartProps) {
  const chart = (
    <BarChart
      data={statusCounts}
      // width/height are required whenever a chart isn't wrapped in
      // ResponsiveContainer (fixedWidth mode) — ResponsiveContainer
      // overrides them via cloneElement in the responsive case, so it's
      // safe to always pass a value.
      width={fixedWidth ?? 600}
      height={240}
      margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
    >
      <CartesianGrid vertical={false} stroke={CHART_GRID_COLOR} />
      <XAxis dataKey="label" tick={{ fill: CHART_AXIS_TEXT_COLOR, fontSize: 12 }} axisLine={{ stroke: CHART_GRID_COLOR }} tickLine={false} />
      <YAxis allowDecimals={false} tick={{ fill: CHART_AXIS_TEXT_COLOR, fontSize: 12 }} axisLine={false} tickLine={false} width={28} />
      <Tooltip formatter={(value: number) => [value, "Tasks"]} />
      <Bar dataKey="taskCount" radius={[4, 4, 0, 0]} maxBarSize={48} isAnimationActive={!fixedWidth}>
        {statusCounts.map((entry, index) => (
          <Cell key={entry.status} fill={STATUS_COLORS[index % STATUS_COLORS.length]} />
        ))}
      </Bar>
    </BarChart>
  );

  if (fixedWidth) {
    return (
      <div style={{ width: fixedWidth, height: 240 }}>{chart}</div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={240}>
      {chart}
    </ResponsiveContainer>
  );
}

export default StatusBarChart;
