import type { AnalyticsData, AnalyticsExportFormat } from "@teampulse/shared";

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export function getAnalytics(workspaceId: string): Promise<AnalyticsData> {
  return fetch(`/workspaces/${workspaceId}/analytics`).then((res) => parseResponse<AnalyticsData>(res));
}

// Not a fetch — consumed directly as an <a href>, so the browser's native
// download flow handles the response (same-origin GET carries the auth
// cookie automatically, and the server sets Content-Disposition: attachment).
export function getAnalyticsExportUrl(workspaceId: string, format: AnalyticsExportFormat): string {
  return `/workspaces/${workspaceId}/analytics/export?format=${format}`;
}
