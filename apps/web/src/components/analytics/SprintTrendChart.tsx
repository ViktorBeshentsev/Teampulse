import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { AnalyticsSprintPoints } from "@teampulse/shared";
import { CHART_AXIS_TEXT_COLOR, CHART_GRID_COLOR, SERIES_COLORS } from "./colors";

interface SprintTrendChartProps {
  sprintPoints: AnalyticsSprintPoints[];
  fixedWidth?: number;
}

// A single series over ordinal sprints — no legend needed (the chart's own
// title already names it), per the dataviz skill's rule that a lone series
// doesn't require a legend box.
function SprintTrendChart({ sprintPoints, fixedWidth }: SprintTrendChartProps) {
  const chart = (
    <LineChart
      data={sprintPoints}
      // width/height are required whenever a chart isn't wrapped in
      // ResponsiveContainer (fixedWidth mode) — ResponsiveContainer
      // overrides them via cloneElement in the responsive case, so it's
      // safe to always pass a value.
      width={fixedWidth ?? 600}
      height={240}
      margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
    >
      <CartesianGrid vertical={false} stroke={CHART_GRID_COLOR} />
      <XAxis dataKey="sprintCode" tick={{ fill: CHART_AXIS_TEXT_COLOR, fontSize: 12 }} axisLine={{ stroke: CHART_GRID_COLOR }} tickLine={false} />
      <YAxis allowDecimals={false} tick={{ fill: CHART_AXIS_TEXT_COLOR, fontSize: 12 }} axisLine={false} tickLine={false} width={28} />
      <Tooltip formatter={(value: number) => [value, "Story Points"]} />
      <Line
        type="monotone"
        dataKey="totalStoryPoints"
        stroke={SERIES_COLORS[0]}
        strokeWidth={2}
        dot={{ r: 4, fill: SERIES_COLORS[0] }}
        isAnimationActive={!fixedWidth}
      />
    </LineChart>
  );

  if (fixedWidth) {
    return <div style={{ width: fixedWidth, height: 240 }}>{chart}</div>;
  }

  return (
    <ResponsiveContainer width="100%" height={240}>
      {chart}
    </ResponsiveContainer>
  );
}

export default SprintTrendChart;
