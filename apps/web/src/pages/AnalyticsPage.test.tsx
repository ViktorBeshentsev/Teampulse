import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AnalyticsPage from "./AnalyticsPage";
import * as analyticsApi from "../api/analytics";
import * as workspacesApi from "../api/workspaces";

vi.mock("../api/analytics");
vi.mock("../api/workspaces");

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/workspace/TP/analytics"]}>
        <Routes>
          <Route path="/workspace/:workspaceKey/analytics" element={<AnalyticsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("AnalyticsPage", () => {
  beforeEach(() => {
    vi.mocked(workspacesApi.listWorkspaces).mockResolvedValue([
      { id: "ws-1", name: "Test", key: "TP", createdAt: "", updatedAt: "" },
    ]);
    vi.mocked(analyticsApi.getAnalytics).mockResolvedValue({
      workspaceId: "ws-1",
      generatedAt: "2026-01-01T00:00:00.000Z",
      statusCounts: [
        { status: "todo", label: "To Do", taskCount: 2 },
        { status: "in_progress", label: "In Progress", taskCount: 1 },
        { status: "review", label: "Review", taskCount: 0 },
        { status: "done", label: "Done", taskCount: 3 },
      ],
      byAssignee: [{ assigneeId: "u1", assigneeName: "Alice", taskCount: 4, storyPoints: 13 }],
      sprintPoints: [{ sprintId: "s1", sprintCode: "2026Q1S1", sprintIndex: 0, totalStoryPoints: 8 }],
      leadTime: { averageLeadTimeHours: 24, sampleSize: 3 },
    });
  });

  it("renders the analytics heading, export button, and fetched sections", async () => {
    renderPage();

    expect(await screen.findByRole("heading", { name: "Analytics" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Export" })).toBeInTheDocument();
    expect(await screen.findByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("24.0h")).toBeInTheDocument();
  });

  it("shows an error state when the workspace can't be resolved", async () => {
    vi.mocked(workspacesApi.listWorkspaces).mockResolvedValue([]);

    renderPage();

    expect(await screen.findByText("Workspace not found.")).toBeInTheDocument();
  });
});
