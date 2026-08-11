import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as boardsApi from "../../api/boards";
import { useCurrentUser } from "../../hooks/useAuth";
import WorkspaceNavTree from "./WorkspaceNavTree";

// SprintTree has its own dedicated test file — stubbed here so this file
// stays focused on WorkspaceNavTree's own wiring (Epics navigates, Sprints
// toggles), not SprintTree's internals.
vi.mock("./SprintTree", () => ({
  default: ({ workspaceId }: { workspaceId: string }) => <p>Sprint tree for {workspaceId}</p>,
}));
vi.mock("../../api/boards");
vi.mock("../../hooks/useAuth", () => ({
  useCurrentUser: vi.fn(),
}));

function RouteMarker() {
  const { workspaceKey, boardName } = useParams<{ workspaceKey?: string; boardName?: string }>();
  return (
    <p>
      Landed on {boardName ? `board ${boardName}` : "epics"} for: {workspaceKey}
    </p>
  );
}

function renderTree() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<WorkspaceNavTree workspaceId="ws-1" workspaceKey="TP" />} />
          <Route path="/workspace/:workspaceKey/epics" element={<RouteMarker />} />
          <Route path="/workspace/:workspaceKey/analytics" element={<RouteMarker />} />
          <Route path="/workspace/:workspaceKey/board/:boardName" element={<RouteMarker />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("WorkspaceNavTree", () => {
  beforeEach(() => {
    vi.mocked(boardsApi.listBoards).mockReset();
    vi.mocked(boardsApi.createBoard).mockReset();
    vi.mocked(boardsApi.listBoards).mockResolvedValue([]);
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "u1", name: "Admin", email: "admin@example.com", role: "admin" },
    } as ReturnType<typeof useCurrentUser>);
  });

  it("does not render the sprint tree until Sprints is expanded", () => {
    renderTree();

    expect(screen.queryByText("Sprint tree for ws-1")).not.toBeInTheDocument();
  });

  it("expands to reveal the sprint tree when Sprints is clicked", async () => {
    const user = userEvent.setup();
    renderTree();

    await user.click(screen.getByRole("button", { name: "Sprints" }));

    expect(screen.getByText("Sprint tree for ws-1")).toBeInTheDocument();
  });

  it("collapses the sprint tree when Sprints is clicked again", async () => {
    const user = userEvent.setup();
    renderTree();

    await user.click(screen.getByRole("button", { name: "Sprints" }));
    await user.click(screen.getByRole("button", { name: "Sprints" }));

    expect(screen.queryByText("Sprint tree for ws-1")).not.toBeInTheDocument();
  });

  it("navigates to the workspace's epics page when Epics is clicked", async () => {
    const user = userEvent.setup();
    renderTree();

    await user.click(screen.getByRole("button", { name: "Epics" }));

    await screen.findByText("Landed on epics for: TP");
  });

  it("navigates to the workspace's analytics page when Analytics is clicked", async () => {
    const user = userEvent.setup();
    renderTree();

    await user.click(screen.getByRole("button", { name: "Analytics" }));

    await screen.findByText("Landed on epics for: TP");
  });

  it("always renders a Backlog link, even when the workspace has no backlog board yet", async () => {
    renderTree();

    expect(await screen.findByRole("button", { name: "Backlog" })).toBeInTheDocument();
  });

  it("navigates to the existing backlog board when one exists, without creating a new one", async () => {
    vi.mocked(boardsApi.listBoards).mockResolvedValue([
      { id: "board-1", workspaceId: "ws-1", name: "Backlog", type: "backlog", position: 0, createdAt: "", updatedAt: "" },
    ]);
    const user = userEvent.setup();
    renderTree();

    await user.click(await screen.findByRole("button", { name: "Backlog" }));

    await screen.findByText("Landed on board Backlog for: TP");
    expect(boardsApi.createBoard).not.toHaveBeenCalled();
  });

  it("creates a backlog board on demand and navigates to it when the workspace doesn't have one yet", async () => {
    vi.mocked(boardsApi.createBoard).mockResolvedValue({
      id: "board-2",
      workspaceId: "ws-1",
      name: "Backlog",
      type: "backlog",
      position: 0,
      createdAt: "",
      updatedAt: "",
    });
    const user = userEvent.setup();
    renderTree();

    await user.click(await screen.findByRole("button", { name: "Backlog" }));

    expect(boardsApi.createBoard).toHaveBeenCalledWith("ws-1", { name: "Backlog", type: "backlog" });
    await screen.findByText("Landed on board Backlog for: TP");
  });

  it("does not create a backlog board for a regular user", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "u1", name: "Regular", email: "regular@example.com", role: "regular" },
    } as ReturnType<typeof useCurrentUser>);
    const user = userEvent.setup();
    renderTree();

    await user.click(await screen.findByRole("button", { name: "Backlog" }));

    expect(boardsApi.createBoard).not.toHaveBeenCalled();
  });
});
