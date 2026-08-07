import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import { beforeEach, describe, it, vi } from "vitest";
import TaskRedirectPage from "./TaskRedirectPage";
import * as tasksApi from "../api/tasks";
import * as workspacesApi from "../api/workspaces";

vi.mock("../api/tasks");
vi.mock("../api/workspaces");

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

const BOARD = {
  id: "board-1",
  workspaceId: "ws-1",
  name: "Main",
  type: "kanban" as const,
  position: 0,
  createdAt: "",
  updatedAt: "",
};

function BoardRouteMarker() {
  const { workspaceKey, boardName, ticketKey } = useParams<{
    workspaceKey: string;
    boardName: string;
    ticketKey: string;
  }>();
  return (
    <p>
      Landed on: {workspaceKey}/{boardName}/{ticketKey}
    </p>
  );
}

function renderPage(taskId = "task-1") {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/task/${taskId}`]}>
        <Routes>
          <Route path="/task/:taskId" element={<TaskRedirectPage />} />
          <Route
            path="/workspace/:workspaceKey/board/:boardName/ticket/:ticketKey"
            element={<BoardRouteMarker />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("TaskRedirectPage", () => {
  beforeEach(() => {
    vi.mocked(tasksApi.getTask).mockResolvedValue(TASK);
    vi.mocked(tasksApi.getTaskBoard).mockResolvedValue(BOARD);
    vi.mocked(workspacesApi.listWorkspaces).mockResolvedValue([
      { id: "ws-1", name: "TeamPulse", key: "TP", createdAt: "", updatedAt: "" },
    ]);
  });

  it("redirects to the task's canonical board+ticket URL", async () => {
    renderPage();

    await screen.findByText("Landed on: TP/Main/TP-1");
  });

  it("shows a not-found message when the task doesn't exist", async () => {
    vi.mocked(tasksApi.getTask).mockRejectedValue(new Error("404"));

    renderPage();

    await screen.findByText("Task not found.");
  });

  it("shows a not-found message when the task has no board (an epic)", async () => {
    vi.mocked(tasksApi.getTaskBoard).mockRejectedValue(new Error("404"));

    renderPage();

    await screen.findByText("Task not found.");
  });
});
