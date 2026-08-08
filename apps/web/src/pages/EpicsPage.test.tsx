import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import EpicsPage from "./EpicsPage";
import * as epicsApi from "../api/epics";
import * as workspacesApi from "../api/workspaces";
import { useCurrentUser } from "../hooks/useAuth";

vi.mock("../api/epics");
vi.mock("../api/workspaces");
vi.mock("../hooks/useAuth", () => ({
  useCurrentUser: vi.fn(),
}));

function EpicRouteMarker() {
  const { epicKey } = useParams<{ epicKey: string }>();
  return <p>Epic route: {epicKey}</p>;
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/workspace/TP/epics"]}>
        <Routes>
          <Route path="/workspace/:workspaceKey/epics" element={<EpicsPage />} />
          <Route path="/workspace/:workspaceKey/epic/:epicKey" element={<EpicRouteMarker />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("EpicsPage", () => {
  beforeEach(() => {
    vi.mocked(workspacesApi.listWorkspaces).mockResolvedValue([
      { id: "ws-1", name: "Test", key: "TP", createdAt: "", updatedAt: "" },
    ]);
    vi.mocked(epicsApi.listEpics).mockResolvedValue([]);
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "u1", name: "Admin", email: "admin@example.com", role: "admin" },
    } as ReturnType<typeof useCurrentUser>);
  });

  it("renders the fetched epics", async () => {
    vi.mocked(epicsApi.listEpics).mockResolvedValue([
      {
        id: "epic-1",
        title: "Redesign onboarding",
        workspaceId: "ws-1",
        key: "TP-E1",
        priority: "medium",
        isEpic: true,
        createdAt: "",
        updatedAt: "",
      },
    ]);

    renderPage();

    await screen.findByText("Redesign onboarding");
    expect(screen.getByText("TP-E1")).toBeInTheDocument();
  });

  it("shows an empty state when there are no epics yet", async () => {
    renderPage();

    await screen.findByText("No epics yet.");
  });

  it("navigates to the epic's own route when a row is clicked", async () => {
    vi.mocked(epicsApi.listEpics).mockResolvedValue([
      {
        id: "epic-1",
        title: "Redesign onboarding",
        workspaceId: "ws-1",
        key: "TP-E1",
        priority: "medium",
        isEpic: true,
        createdAt: "",
        updatedAt: "",
      },
    ]);
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByText("Redesign onboarding"));

    await screen.findByText("Epic route: TP-E1");
  });

  it("opens the create epic modal when + New epic is clicked", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("No epics yet.");

    await user.click(screen.getByRole("button", { name: "+ New epic" }));

    expect(screen.getByRole("heading", { name: "New epic" })).toBeInTheDocument();
  });

  it("hides the + New epic button for a regular user", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "u2", name: "Regular", email: "regular@example.com", role: "regular" },
    } as ReturnType<typeof useCurrentUser>);
    renderPage();

    await screen.findByText("No epics yet.");

    expect(screen.queryByRole("button", { name: "+ New epic" })).not.toBeInTheDocument();
  });
});
