import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation, useParams } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as boardsApi from "../../api/boards";
import * as workspacesApi from "../../api/workspaces";
import { useCurrentUser } from "../../hooks/useAuth";
import Sidebar from "./Sidebar";

vi.mock("../../api/workspaces");
vi.mock("../../api/boards");
vi.mock("../../hooks/useAuth", () => ({
  useCurrentUser: vi.fn(),
}));

function RouteMarker() {
  const { workspaceKey } = useParams<{ workspaceKey?: string }>();
  const location = useLocation();
  return (
    <div data-testid="route-marker" data-pathname={location.pathname}>
      {workspaceKey ?? "home"}
    </div>
  );
}

function renderSidebar(initialPath = "/workspace/AC/board/Main") {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route
            path="/workspace/:workspaceKey/board/:boardName"
            element={
              <>
                <Sidebar />
                <RouteMarker />
              </>
            }
          />
          <Route
            path="/workspace/:workspaceKey/epics"
            element={
              <>
                <Sidebar />
                <RouteMarker />
              </>
            }
          />
          <Route
            path="/workspace/:workspaceKey"
            element={
              <>
                <Sidebar />
                <RouteMarker />
              </>
            }
          />
          <Route
            path="/"
            element={
              <>
                <Sidebar />
                <RouteMarker />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Sidebar", () => {
  beforeEach(() => {
    vi.mocked(workspacesApi.listWorkspaces).mockReset();
    vi.mocked(workspacesApi.deleteWorkspace).mockReset();
    vi.mocked(boardsApi.listBoards).mockReset();
    vi.mocked(workspacesApi.listWorkspaces).mockResolvedValue([
      { id: "ws-1", name: "Acme Corp", key: "AC", createdAt: "", updatedAt: "" },
    ]);
    vi.mocked(workspacesApi.deleteWorkspace).mockResolvedValue(undefined);
    vi.mocked(boardsApi.listBoards).mockResolvedValue([]);
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "u1", name: "Admin", email: "admin@example.com", role: "admin" },
    } as ReturnType<typeof useCurrentUser>);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders the app name", () => {
    renderSidebar();

    expect(screen.getByText("TeamPulse")).toBeInTheDocument();
  });

  it("navigates to the home page when the TeamPulse banner is clicked", async () => {
    const user = userEvent.setup();
    renderSidebar();

    await user.click(screen.getByRole("button", { name: "TeamPulse" }));

    expect(await screen.findByTestId("route-marker")).toHaveAttribute("data-pathname", "/");
  });

  it("lists workspaces from useWorkspaces", async () => {
    renderSidebar();

    expect(await screen.findByRole("button", { name: "Acme Corp" })).toBeInTheDocument();
  });

  it("hides the new-workspace and delete-workspace controls for a non-admin", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "u1", name: "Regular", email: "regular@example.com", role: "regular" },
    } as ReturnType<typeof useCurrentUser>);
    renderSidebar();
    await screen.findByRole("button", { name: "Acme Corp" });

    expect(screen.queryByRole("button", { name: "New workspace" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: 'Delete workspace "Acme Corp"' })).not.toBeInTheDocument();
  });

  it("opens the create workspace modal", async () => {
    const user = userEvent.setup();
    renderSidebar();

    await user.click(screen.getByRole("button", { name: "New workspace" }));

    expect(screen.getByRole("heading", { name: "New workspace" })).toBeInTheDocument();
  });

  it("deletes a workspace after the user confirms", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    renderSidebar();
    await screen.findByRole("button", { name: "Acme Corp" });

    await user.click(screen.getByRole("button", { name: 'Delete workspace "Acme Corp"' }));

    expect(workspacesApi.deleteWorkspace).toHaveBeenCalledWith("ws-1");
  });

  it("does not delete when the user cancels the confirmation", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const user = userEvent.setup();
    renderSidebar();
    await screen.findByRole("button", { name: "Acme Corp" });

    await user.click(screen.getByRole("button", { name: 'Delete workspace "Acme Corp"' }));

    expect(workspacesApi.deleteWorkspace).not.toHaveBeenCalled();
  });

  it("navigates to another workspace's overview page after deleting the active one", async () => {
    vi.mocked(workspacesApi.listWorkspaces).mockResolvedValue([
      { id: "ws-1", name: "Acme Corp", key: "AC", createdAt: "", updatedAt: "" },
      { id: "ws-2", name: "Beta Inc", key: "BI", createdAt: "", updatedAt: "" },
    ]);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    renderSidebar();
    await screen.findByRole("button", { name: "Acme Corp" });

    await user.click(screen.getByRole("button", { name: 'Delete workspace "Acme Corp"' }));

    expect(await screen.findByTestId("route-marker")).toHaveTextContent("BI");
  });

  it("navigates home after deleting the only workspace", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    renderSidebar();
    await screen.findByRole("button", { name: "Acme Corp" });

    await user.click(screen.getByRole("button", { name: 'Delete workspace "Acme Corp"' }));

    expect(await screen.findByTestId("route-marker")).toHaveTextContent("home");
  });

  it("expands a workspace to reveal Epics/Sprints without navigating away, independent of the label button", async () => {
    const user = userEvent.setup();
    renderSidebar();
    await screen.findByRole("button", { name: "Acme Corp" });

    await user.click(screen.getByRole("button", { name: 'Expand workspace "Acme Corp"' }));

    expect(screen.getByRole("button", { name: "Epics" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sprints" })).toBeInTheDocument();
    // Still on the original route — expanding is not the same as selecting.
    expect(screen.getByTestId("route-marker")).toHaveTextContent("AC");
  });

  it("collapses back when the chevron is clicked again", async () => {
    const user = userEvent.setup();
    renderSidebar();
    await screen.findByRole("button", { name: "Acme Corp" });

    await user.click(screen.getByRole("button", { name: 'Expand workspace "Acme Corp"' }));
    expect(screen.getByRole("button", { name: "Epics" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: 'Collapse workspace "Acme Corp"' }));
    expect(screen.queryByRole("button", { name: "Epics" })).not.toBeInTheDocument();
  });

  it("navigates to the workspace's own overview page when its name is clicked", async () => {
    vi.mocked(workspacesApi.listWorkspaces).mockResolvedValue([
      { id: "ws-1", name: "Acme Corp", key: "AC", createdAt: "", updatedAt: "" },
      { id: "ws-2", name: "Beta Inc", key: "BI", createdAt: "", updatedAt: "" },
    ]);
    const user = userEvent.setup();
    renderSidebar();
    await screen.findByRole("button", { name: "Beta Inc" });

    await user.click(screen.getByRole("button", { name: "Beta Inc" }));

    expect(await screen.findByTestId("route-marker")).toHaveTextContent("BI");
    expect(boardsApi.listBoards).not.toHaveBeenCalled();
  });

  it("navigates to the workspace's own overview page even when already viewing one of its boards (regression: used to no-op)", async () => {
    const user = userEvent.setup();
    renderSidebar("/workspace/AC/board/Main");
    await screen.findByRole("button", { name: "Acme Corp" });
    expect(screen.getByTestId("route-marker")).toHaveAttribute("data-pathname", "/workspace/AC/board/Main");

    await user.click(screen.getByRole("button", { name: "Acme Corp" }));

    await waitFor(() => {
      expect(screen.getByTestId("route-marker")).toHaveAttribute("data-pathname", "/workspace/AC");
    });
  });

  it("navigates to the workspace's Epics page when clicked", async () => {
    const user = userEvent.setup();
    renderSidebar();
    await screen.findByRole("button", { name: "Acme Corp" });

    await user.click(screen.getByRole("button", { name: 'Expand workspace "Acme Corp"' }));
    await user.click(screen.getByRole("button", { name: "Epics" }));

    expect(await screen.findByTestId("route-marker")).toHaveTextContent("AC");
  });
});
