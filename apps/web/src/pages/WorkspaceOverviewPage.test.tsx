import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import WorkspaceOverviewPage from "./WorkspaceOverviewPage";
import * as workspacesApi from "../api/workspaces";
import * as epicsApi from "../api/epics";
import * as boardsApi from "../api/boards";
import * as sprintsApi from "../api/sprints";
import { useCurrentUser } from "../hooks/useAuth";

vi.mock("../api/workspaces");
vi.mock("../api/epics");
vi.mock("../api/boards");
vi.mock("../api/sprints");
vi.mock("../hooks/useAuth", () => ({
  useCurrentUser: vi.fn(),
}));

vi.mock("../components/MarkdownEditor", () => ({
  default: ({
    value,
    onChange,
    placeholder,
  }: {
    value: string;
    onChange: (markdown: string) => void;
    placeholder?: string;
  }) => (
    <textarea
      aria-label={placeholder}
      placeholder={placeholder}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

const WORKSPACE = {
  id: "ws-1",
  name: "Marketing",
  key: "MKT",
  createdAt: "",
  updatedAt: "",
};

const SPRINTS = [
  {
    id: "sprint-1",
    workspaceId: "ws-1",
    boardId: "board-sprint-1",
    sprintIndex: 13,
    quarterLabel: "2026Q3",
    sprintNumberInQuarter: 1,
    code: "2026Q3S1",
    startDate: "2026-07-06",
    endDate: "2026-07-19",
    status: "completed" as const,
    createdAt: "",
    updatedAt: "",
  },
  {
    id: "sprint-2",
    workspaceId: "ws-1",
    boardId: "board-sprint-2",
    sprintIndex: 14,
    quarterLabel: "2026Q3",
    sprintNumberInQuarter: 2,
    code: "2026Q3S2",
    startDate: "2026-07-20",
    endDate: "2026-08-02",
    status: "active" as const,
    createdAt: "",
    updatedAt: "",
  },
];

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/workspace/MKT"]}>
        <Routes>
          <Route path="/workspace/:workspaceKey" element={<WorkspaceOverviewPage />} />
          <Route path="/workspace/:workspaceKey/epics" element={<p>Epics page</p>} />
          <Route path="/workspace/:workspaceKey/board/:boardName" element={<p>Board page</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("WorkspaceOverviewPage", () => {
  beforeEach(() => {
    vi.mocked(workspacesApi.listWorkspaces).mockResolvedValue([WORKSPACE]);
    vi.mocked(workspacesApi.updateWorkspace).mockResolvedValue({ ...WORKSPACE, description: "Updated" });
    vi.mocked(epicsApi.listEpics).mockResolvedValue([]);
    vi.mocked(boardsApi.listBoards).mockResolvedValue([]);
    vi.mocked(sprintsApi.listSprints).mockResolvedValue(SPRINTS);
    vi.mocked(sprintsApi.generateNextSprintPeriod).mockResolvedValue(SPRINTS);
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "u1", name: "Admin", email: "admin@example.com", role: "admin" },
    } as ReturnType<typeof useCurrentUser>);
  });

  it("renders the workspace name and key", async () => {
    renderPage();

    await screen.findByRole("heading", { name: "Marketing" });
    expect(screen.getByText("MKT")).toBeInTheDocument();
  });

  it("shows an add-description prompt when there is none, and saves a new one", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "+ Add description" }));
    const editor = screen.getByLabelText("Add a description");
    await user.type(editor, "What this team does");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(workspacesApi.updateWorkspace).toHaveBeenCalledWith("ws-1", { description: "What this team does" });
  });

  it("links to the Epics page with the current epic count", async () => {
    vi.mocked(epicsApi.listEpics).mockResolvedValue([
      { id: "e1", title: "Epic 1", workspaceId: "ws-1", key: "MKT-E1", priority: "medium", isEpic: true, createdAt: "", updatedAt: "" },
    ]);
    const user = userEvent.setup();
    renderPage();

    await screen.findByText("1 epic");
    await user.click(screen.getByRole("button", { name: /Epics/ }));

    await screen.findByText("Epics page");
  });

  it("offers to create a backlog board when the workspace has none yet", async () => {
    renderPage();

    expect(await screen.findByRole("button", { name: "+ Create backlog board" })).toBeInTheDocument();
  });

  it("links to the existing backlog board instead of offering to create one", async () => {
    vi.mocked(boardsApi.listBoards).mockResolvedValue([
      { id: "board-1", workspaceId: "ws-1", name: "Backlog", type: "backlog", position: 0, createdAt: "", updatedAt: "" },
    ]);
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: /Backlog/ }));

    await screen.findByText("Board page");
  });

  it("groups sprints by quarter and navigates to a sprint's board on click", async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByText("2026Q3");
    await user.click(screen.getByRole("button", { name: /2026Q3S2/ }));

    await screen.findByText("Board page");
  });

  it("requests one more quarter when clicking + Add quarter", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "+ Add quarter" }));

    expect(sprintsApi.generateNextSprintPeriod).toHaveBeenCalledWith("ws-1", { unit: "quarter" });
  });

  it("disables + Add year when the furthest-generated quarter isn't a Q4 yet", async () => {
    renderPage();

    expect(await screen.findByRole("button", { name: "+ Add year" })).toBeDisabled();
  });

  it("jumps to next year when clicking + Add year, once the furthest quarter is a Q4", async () => {
    vi.mocked(sprintsApi.listSprints).mockResolvedValue([
      ...SPRINTS,
      {
        id: "sprint-3",
        workspaceId: "ws-1",
        boardId: "board-sprint-3",
        sprintIndex: 25,
        quarterLabel: "2026Q4",
        sprintNumberInQuarter: 6,
        code: "2026Q4S6",
        startDate: "2026-12-21",
        endDate: "2027-01-03",
        status: "planned" as const,
        createdAt: "",
        updatedAt: "",
      },
    ]);
    const user = userEvent.setup();
    renderPage();

    await screen.findByText("2026Q4");
    const addYearButton = screen.getByRole("button", { name: "+ Add year" });
    expect(addYearButton).not.toBeDisabled();
    await user.click(addYearButton);

    expect(sprintsApi.generateNextSprintPeriod).toHaveBeenCalledWith("ws-1", { unit: "year" });
  });

  it("hides description editing, backlog creation, and sprint-generation controls for a regular user", async () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "u2", name: "Regular", email: "regular@example.com", role: "regular" },
    } as ReturnType<typeof useCurrentUser>);
    renderPage();

    await screen.findByRole("heading", { name: "Marketing" });
    expect(screen.queryByRole("button", { name: "+ Add description" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "+ Create backlog board" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "+ Add quarter" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "+ Add year" })).not.toBeInTheDocument();
  });
});
