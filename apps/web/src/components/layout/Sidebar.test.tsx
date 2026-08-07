import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as boardsApi from "../../api/boards";
import * as workspacesApi from "../../api/workspaces";
import Sidebar from "./Sidebar";

vi.mock("../../api/workspaces");
vi.mock("../../api/boards");

function RouteMarker() {
  const { workspaceKey } = useParams<{ workspaceKey?: string }>();
  return <div data-testid="route-marker">{workspaceKey ?? "home"}</div>;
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
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders the app name", () => {
    renderSidebar();

    expect(screen.getByText("TeamPulse")).toBeInTheDocument();
  });

  it("lists workspaces from useWorkspaces", async () => {
    renderSidebar();

    expect(await screen.findByRole("button", { name: "Acme Corp" })).toBeInTheDocument();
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

  it("navigates to another workspace's first board after deleting the active one", async () => {
    vi.mocked(workspacesApi.listWorkspaces).mockResolvedValue([
      { id: "ws-1", name: "Acme Corp", key: "AC", createdAt: "", updatedAt: "" },
      { id: "ws-2", name: "Beta Inc", key: "BI", createdAt: "", updatedAt: "" },
    ]);
    vi.mocked(boardsApi.listBoards).mockResolvedValue([
      { id: "board-9", workspaceId: "ws-2", name: "Main", type: "kanban", position: 0, createdAt: "", updatedAt: "" },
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
});
