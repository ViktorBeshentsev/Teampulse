import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AnalyticsPrintPage from "./AnalyticsPrintPage";
import * as analyticsApi from "../api/analytics";
import * as workspacesApi from "../api/workspaces";

vi.mock("../api/analytics");
vi.mock("../api/workspaces");

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/workspace/TP/analytics/print"]}>
        <Routes>
          <Route path="/workspace/:workspaceKey/analytics/print" element={<AnalyticsPrintPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const EMPTY_ANALYTICS = {
  workspaceId: "ws-1",
  generatedAt: "2026-01-01T00:00:00.000Z",
  statusCounts: [
    { status: "todo" as const, label: "To Do", taskCount: 0 },
    { status: "in_progress" as const, label: "In Progress", taskCount: 0 },
    { status: "review" as const, label: "Review", taskCount: 0 },
    { status: "done" as const, label: "Done", taskCount: 0 },
  ],
  byAssignee: [],
  sprintPoints: [],
  leadTime: { averageLeadTimeHours: null, sampleSize: 0 },
};

describe("AnalyticsPrintPage", () => {
  beforeEach(() => {
    vi.mocked(workspacesApi.listWorkspaces).mockResolvedValue([
      { id: "ws-1", name: "Test", key: "TP", createdAt: "", updatedAt: "" },
    ]);
  });

  it("renders no AppShell chrome, only the heading and analytics content", async () => {
    vi.mocked(analyticsApi.getAnalytics).mockResolvedValue(EMPTY_ANALYTICS);

    renderPage();

    expect(await screen.findByRole("heading", { name: "Analytics — Test" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Export" })).not.toBeInTheDocument();
  });

  it("only renders the print-ready marker once the analytics query has resolved", async () => {
    vi.mocked(analyticsApi.getAnalytics).mockResolvedValue(EMPTY_ANALYTICS);

    const { container } = renderPage();

    expect(container.querySelector('[data-analytics-print-ready="true"]')).not.toBeInTheDocument();

    await waitFor(() =>
      expect(container.querySelector('[data-analytics-print-ready="true"]')).toBeInTheDocument(),
    );
  });
});
