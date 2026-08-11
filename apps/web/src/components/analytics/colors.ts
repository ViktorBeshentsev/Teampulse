// A fixed-order categorical palette, validated for colorblind-safe adjacent
// separation and lightness/chroma (see the dataviz skill's validate_palette
// script) against this app's white chart surface. Assigned by entity
// identity, never by rank — a status/assignee always gets the same color
// regardless of how the list is sorted or filtered.
export const STATUS_COLORS = ["#00a6eb", "#7c5cbf", "#e6a700", "#2ea86d"];

// Two series (task count, story points) on the assignee chart.
export const SERIES_COLORS = ["#00a6eb", "#e6a700"];

export const CHART_GRID_COLOR = "#e2e8f0"; // slate-200
export const CHART_AXIS_TEXT_COLOR = "#64748b"; // slate-500
