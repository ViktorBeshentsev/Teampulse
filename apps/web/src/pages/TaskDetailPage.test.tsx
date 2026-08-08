import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import TaskDetailPage from "./TaskDetailPage";
import * as api from "../api/tasks";
import * as usersApi from "../api/users";
import * as notesApi from "../api/notes";
import * as workspacesApi from "../api/workspaces";
import * as boardsApi from "../api/boards";
import * as boardColumnsApi from "../api/board-columns";
import * as authApi from "../api/auth";

vi.mock("../api/tasks");
vi.mock("../api/users");
vi.mock("../api/notes");
vi.mock("../api/workspaces");
vi.mock("../api/boards");
vi.mock("../api/board-columns");
vi.mock("../api/auth");

const COLUMNS = [{ id: "col-1", boardId: "board-1", label: "Todo", position: 0, createdAt: "" }];

const TASK = {
  id: "task-1",
  title: "Write docs",
  workspaceId: "ws-1",
  columnId: "col-1",
  key: "TP-1",
  priority: "medium" as const,
  createdAt: "",
  updatedAt: "",
};

function BoardRouteMarker() {
  const { workspaceKey, boardName } = useParams<{ workspaceKey: string; boardName: string }>();
  return (
    <p>
      Board route: {workspaceKey}/{boardName}
    </p>
  );
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/workspace/TP/board/Main/ticket/TP-1"]}>
        <Routes>
          <Route
            path="/workspace/:workspaceKey/board/:boardName/ticket/:ticketKey"
            element={<TaskDetailPage />}
          />
          <Route path="/workspace/:workspaceKey/board/:boardName" element={<BoardRouteMarker />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("TaskDetailPage", () => {
  beforeEach(() => {
    vi.mocked(usersApi.listUsers).mockResolvedValue([]);
    vi.mocked(notesApi.listNotes).mockResolvedValue([]);
    vi.mocked(workspacesApi.listWorkspaces).mockResolvedValue([
      { id: "ws-1", name: "Test", key: "TP", createdAt: "", updatedAt: "" },
    ]);
    vi.mocked(boardsApi.listBoards).mockResolvedValue([
      { id: "board-1", workspaceId: "ws-1", name: "Main", type: "kanban", position: 0, createdAt: "", updatedAt: "" },
    ]);
    vi.mocked(boardColumnsApi.listBoardColumns).mockResolvedValue(COLUMNS);
    vi.mocked(authApi.getCurrentUser).mockResolvedValue({
      id: "u1",
      name: "Bob",
      email: "bob@example.com",
      createdAt: "",
      role: "regular",
    });
  });

  it("shows a loading message while the ticket key is being resolved", () => {
    vi.mocked(api.getTaskByKey).mockReturnValue(new Promise(() => {}));

    renderPage();

    expect(screen.getByText("Loading task…")).toBeInTheDocument();
  });

  it("shows a not-found message with a way back when the ticket key doesn't resolve", async () => {
    vi.mocked(api.getTaskByKey).mockRejectedValue(new Error("Request failed with status 404"));
    const user = userEvent.setup();
    renderPage();

    await screen.findByText("Task not found.");
    await user.click(screen.getByRole("button", { name: "Back to board" }));

    await screen.findByText("Board route: TP/Main");
  });

  it("shows a not-found message with a way back when the board name doesn't resolve", async () => {
    vi.mocked(boardsApi.listBoards).mockResolvedValue([]);
    vi.mocked(api.getTaskByKey).mockResolvedValue(TASK);
    vi.mocked(api.getTask).mockResolvedValue(TASK);
    const user = userEvent.setup();
    renderPage();

    await screen.findByText("Task not found.");
    await user.click(screen.getByRole("button", { name: "Back to board" }));

    await screen.findByText("Board route: TP/Main");
  });

  it("renders the fetched task inside TaskDetailPanel", async () => {
    vi.mocked(api.getTaskByKey).mockResolvedValue(TASK);
    vi.mocked(api.getTask).mockResolvedValue(TASK);

    renderPage();

    await screen.findByText("TP-1");
    expect(screen.getByRole("heading", { name: "Write docs" })).toBeInTheDocument();
    expect(api.getTaskByKey).toHaveBeenCalledWith("TP-1");
    expect(api.getTask).toHaveBeenCalledWith("task-1");
    expect(boardColumnsApi.listBoardColumns).toHaveBeenCalledWith("board-1");
  });

  it("navigates back to the board when Back to board is clicked", async () => {
    vi.mocked(api.getTaskByKey).mockResolvedValue(TASK);
    vi.mocked(api.getTask).mockResolvedValue(TASK);
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Back to board" }));

    await screen.findByText("Board route: TP/Main");
  });
});
