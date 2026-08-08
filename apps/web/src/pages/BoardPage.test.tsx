import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import BoardPage from "./BoardPage";
import * as api from "../api/tasks";
import * as authApi from "../api/auth";
import * as usersApi from "../api/users";
import * as workspacesApi from "../api/workspaces";
import * as boardsApi from "../api/boards";
import * as boardColumnsApi from "../api/board-columns";
import * as sprintsApi from "../api/sprints";

vi.mock("../api/tasks");
vi.mock("../api/auth");
vi.mock("../api/users");
vi.mock("../api/workspaces");
vi.mock("../api/boards");
vi.mock("../api/board-columns");
vi.mock("../api/sprints");

const COLUMNS = [
  { id: "col-todo", boardId: "board-1", label: "Todo", position: 0, createdAt: "" },
  { id: "col-in-progress", boardId: "board-1", label: "In Progress", position: 1, createdAt: "" },
  { id: "col-review", boardId: "board-1", label: "Review", position: 2, createdAt: "" },
  { id: "col-done", boardId: "board-1", label: "Done", position: 3, createdAt: "" },
];

function TaskRouteMarker() {
  const { ticketKey } = useParams<{ ticketKey: string }>();
  return <p>Task route: {ticketKey}</p>;
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/workspace/TP/board/Main"]}>
        <Routes>
          <Route path="/workspace/:workspaceKey/board/:boardName" element={<BoardPage />} />
          <Route
            path="/workspace/:workspaceKey/board/:boardName/ticket/:ticketKey"
            element={<TaskRouteMarker />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("BoardPage", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(api.listTasks).mockResolvedValue([]);
    vi.mocked(usersApi.listUsers).mockResolvedValue([]);
    vi.mocked(workspacesApi.listWorkspaces).mockResolvedValue([
      { id: "ws-1", name: "Test", key: "TP", createdAt: "", updatedAt: "" },
    ]);
    vi.mocked(boardsApi.listBoards).mockResolvedValue([
      { id: "board-1", workspaceId: "ws-1", name: "Main", type: "kanban", position: 0, createdAt: "", updatedAt: "" },
    ]);
    vi.mocked(boardColumnsApi.listBoardColumns).mockResolvedValue(COLUMNS);
    vi.mocked(authApi.getCurrentUser).mockResolvedValue({
      id: "u1",
      name: "Admin",
      email: "admin@example.com",
      createdAt: "",
      role: "admin",
    });
  });

  it("renders the fetched tasks into the board", async () => {
    vi.mocked(api.listTasks).mockResolvedValue([
      {
        id: "1",
        title: "Write docs",
        workspaceId: "ws-1",
        columnId: "col-todo",
        key: "TP-1",
        priority: "medium",
        createdAt: "",
        updatedAt: "",
      },
    ]);

    renderPage();

    await screen.findByText("Write docs");
  });

  it("renders all four board columns even with no tasks", async () => {
    renderPage();

    await screen.findByText("Todo");
    expect(screen.getByText("In Progress")).toBeInTheDocument();
    expect(screen.getByText("Review")).toBeInTheDocument();
    expect(screen.getByText("Done")).toBeInTheDocument();
  });

  it("passes a non-'all' stored priority filter through to useTasks", async () => {
    localStorage.setItem("teampulse.priorityFilter", "urgent");

    renderPage();

    await waitFor(() => expect(api.listTasks).toHaveBeenCalledWith("board-1", "urgent", undefined, undefined));
  });

  it("passes the boardId from the route through to useTasks", async () => {
    renderPage();

    await waitFor(() => expect(api.listTasks).toHaveBeenCalledWith("board-1", undefined, undefined, undefined));
  });

  it("shows an error message when the task list fails to load", async () => {
    vi.mocked(api.listTasks).mockRejectedValue(new Error("boom"));

    renderPage();

    await screen.findByText("Failed to load tasks.");
  });

  it("opens the create task modal when + New task is clicked", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Todo");

    await user.click(screen.getByRole("button", { name: "+ New task" }));

    expect(screen.getByRole("heading", { name: "New task" })).toBeInTheDocument();
  });

  it("narrows the board to tasks matching the search query", async () => {
    vi.mocked(api.listTasks).mockResolvedValue([
      {
        id: "1",
        title: "Write docs",
        workspaceId: "ws-1",
        columnId: "col-todo",
        key: "TP-1",
        priority: "medium",
        createdAt: "",
        updatedAt: "",
      },
      {
        id: "2",
        title: "Fix bug",
        workspaceId: "ws-1",
        columnId: "col-todo",
        key: "TP-2",
        priority: "medium",
        createdAt: "",
        updatedAt: "",
      },
    ]);
    const user = userEvent.setup();
    renderPage();

    await screen.findByText("Write docs");
    expect(screen.getByText("Fix bug")).toBeInTheDocument();

    await user.type(screen.getByRole("textbox", { name: "Search tasks" }), "docs");

    expect(screen.getByText("Write docs")).toBeInTheDocument();
    expect(screen.queryByText("Fix bug")).not.toBeInTheDocument();
  });

  it("reorders tasks within a column when Title (A-Z) sort is selected", async () => {
    vi.mocked(api.listTasks).mockResolvedValue([
      {
        id: "1",
        title: "Zebra task",
        workspaceId: "ws-1",
        columnId: "col-todo",
        key: "TP-1",
        priority: "medium",
        createdAt: "",
        updatedAt: "",
      },
      {
        id: "2",
        title: "Apple task",
        workspaceId: "ws-1",
        columnId: "col-todo",
        key: "TP-2",
        priority: "medium",
        createdAt: "",
        updatedAt: "",
      },
    ]);
    const user = userEvent.setup();
    const { container } = renderPage();

    await screen.findByText("Zebra task");
    expect(container.innerHTML.indexOf("Zebra task")).toBeLessThan(container.innerHTML.indexOf("Apple task"));

    await user.selectOptions(screen.getByRole("combobox", { name: "Sort by" }), "title");

    expect(container.innerHTML.indexOf("Apple task")).toBeLessThan(container.innerHTML.indexOf("Zebra task"));
  });

  it("navigates to the task's own route when a card is clicked", async () => {
    vi.mocked(api.listTasks).mockResolvedValue([
      {
        id: "task-1",
        title: "Write docs",
        workspaceId: "ws-1",
        columnId: "col-todo",
        key: "TP-1",
        priority: "medium",
        createdAt: "",
        updatedAt: "",
      },
    ]);
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByText("Write docs"));

    await screen.findByText("Task route: TP-1");
  });

  it("shows SprintHeader for a sprint-type board", async () => {
    vi.mocked(boardsApi.listBoards).mockResolvedValue([
      { id: "board-1", workspaceId: "ws-1", name: "2026Q1S1", type: "sprint", position: 0, createdAt: "", updatedAt: "" },
    ]);
    vi.mocked(sprintsApi.getSprintByBoard).mockResolvedValue({
      id: "sprint-1",
      workspaceId: "ws-1",
      boardId: "board-1",
      sprintIndex: 0,
      quarterLabel: "2026Q1",
      sprintNumberInQuarter: 1,
      code: "2026Q1S1",
      startDate: "2026-01-05",
      endDate: "2026-01-18",
      status: "planned",
      createdAt: "",
      updatedAt: "",
    });
    vi.mocked(sprintsApi.listSprints).mockResolvedValue([]);

    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={["/workspace/TP/board/2026Q1S1"]}>
          <Routes>
            <Route path="/workspace/:workspaceKey/board/:boardName" element={<BoardPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await screen.findByText("2026Q1S1");
    expect(screen.getByRole("button", { name: "Start Sprint" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "New board" })).not.toBeInTheDocument();
  });

  it("shows a plain 'Backlog' heading for a backlog-type board", async () => {
    vi.mocked(boardsApi.listBoards).mockResolvedValue([
      { id: "board-1", workspaceId: "ws-1", name: "Main", type: "backlog", position: 0, createdAt: "", updatedAt: "" },
    ]);
    vi.mocked(boardColumnsApi.listBoardColumns).mockResolvedValue([
      { id: "col-backlog", boardId: "board-1", label: "Backlog", position: 0, createdAt: "" },
    ]);
    vi.mocked(api.listTasks).mockResolvedValue([]);

    renderPage();

    await screen.findByRole("heading", { name: "Backlog" });
    expect(screen.queryByRole("button", { name: "New board" })).not.toBeInTheDocument();
  });

  it("shows a plain heading with the board's own name for a kanban-type board, with no tabs or board-management controls", async () => {
    renderPage();

    await screen.findByRole("heading", { name: "Main" });
    expect(screen.queryByRole("button", { name: "New board" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Delete board/)).not.toBeInTheDocument();
  });

  it("renders BacklogList instead of the Kanban columns for a backlog-type board", async () => {
    vi.mocked(boardsApi.listBoards).mockResolvedValue([
      { id: "board-1", workspaceId: "ws-1", name: "Main", type: "backlog", position: 0, createdAt: "", updatedAt: "" },
    ]);
    vi.mocked(boardColumnsApi.listBoardColumns).mockResolvedValue([
      { id: "col-backlog", boardId: "board-1", label: "Backlog", position: 0, createdAt: "" },
    ]);
    vi.mocked(api.listTasks).mockResolvedValue([
      {
        id: "1",
        title: "Write docs",
        workspaceId: "ws-1",
        columnId: "col-backlog",
        key: "TP-1",
        priority: "medium",
        createdAt: "",
        updatedAt: "",
      },
    ]);

    renderPage();

    await screen.findByText("Write docs");
    expect(screen.queryByText("Todo", { selector: "span" })).not.toBeInTheDocument();
  });
});
