import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { AnalyticsData } from "@teampulse/shared";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../api/analytics";
import { useAnalytics } from "./useAnalytics";

vi.mock("../api/analytics");

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { Wrapper };
}

const sampleData: AnalyticsData = {
  workspaceId: "ws-1",
  generatedAt: "2026-01-01T00:00:00.000Z",
  statusCounts: [],
  byAssignee: [],
  sprintPoints: [],
  leadTime: { averageLeadTimeHours: null, sampleSize: 0 },
};

describe("useAnalytics", () => {
  beforeEach(() => {
    vi.mocked(api.getAnalytics).mockReset();
  });

  it("fetches analytics for a given workspaceId", async () => {
    vi.mocked(api.getAnalytics).mockResolvedValue(sampleData);

    const { result } = renderHook(() => useAnalytics("ws-1"), { wrapper: createWrapper().Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.getAnalytics).toHaveBeenCalledWith("ws-1");
    expect(result.current.data).toEqual(sampleData);
  });

  it("does not fetch when no workspaceId is given", () => {
    renderHook(() => useAnalytics(undefined), { wrapper: createWrapper().Wrapper });

    expect(api.getAnalytics).not.toHaveBeenCalled();
  });
});
