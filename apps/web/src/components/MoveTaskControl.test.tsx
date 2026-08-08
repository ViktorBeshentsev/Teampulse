import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import type { Board, Task } from "@teampulse/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MoveTaskControl from "./MoveTaskControl";
import { useBoards } from "../hooks/useBoards";
import { useUpdateTask } from "../hooks/useTasks";
import * as boardColumnsApi from "../api/board-columns";

vi.mock("../hooks/useBoards", () => ({
  useBoards: vi.fn(),
}));

vi.mock("../hooks/useTasks", () => ({
  useUpdateTask: vi.fn(),
}));

vi.mock("../api/board-columns");

const TASK: Task = {
  id: "task-1",
  title: "Write docs",
  workspaceId: "ws-1",
  columnId: "col-backlog",
  key: "TP-1",
  priority: "medium",
  createdAt: "",
  updatedAt: "",
};

const BACKLOG_BOARD: Board = {
  id: "board-backlog",
  workspaceId: "ws-1",
  name: "Backlog",
  type: "backlog",
  position: 0,
  createdAt: "",
  updatedAt: "",
};

const MAIN_BOARD: Board = {
  id: "board-main",
  workspaceId: "ws-1",
  name: "Main",
  type: "kanban",
  position: 1,
  createdAt: "",
  updatedAt: "",
};

const SPRINT_1: Board = {
  id: "board-sprint-1",
  workspaceId: "ws-1",
  name: "Sprint 1",
  type: "sprint",
  position: 2,
  createdAt: "",
  updatedAt: "",
};

const SPRINT_2: Board = {
  id: "board-sprint-2",
  workspaceId: "ws-1",
  name: "Sprint 2",
  type: "sprint",
  position: 3,
  createdAt: "",
  updatedAt: "",
};

function RouteMarker() {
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

function renderControl(currentBoard: Board) {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route
          path="/"
          element={<MoveTaskControl task={TASK} currentBoard={currentBoard} workspaceKey="TP" />}
        />
        <Route path="/workspace/:workspaceKey/board/:boardName/ticket/:ticketKey" element={<RouteMarker />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("MoveTaskControl", () => {
  const updateTaskMutate = vi.fn();

  beforeEach(() => {
    updateTaskMutate.mockReset();
    vi.mocked(useUpdateTask).mockReturnValue({ mutate: updateTaskMutate } as ReturnType<typeof useUpdateTask>);
    vi.mocked(boardColumnsApi.listBoardColumns).mockReset();
  });

  it("offers only the workspace's real sprint boards when the task is on the backlog board, never a general-purpose kanban board", async () => {
    // Regression test: a general-purpose "kanban" board like "Main" is never
    // a valid sprint-move target, even though it's a sibling non-backlog
    // board in the same workspace — only real "sprint"-type boards qualify.
    vi.mocked(useBoards).mockReturnValue({
      data: [BACKLOG_BOARD, MAIN_BOARD, SPRINT_1, SPRINT_2],
    } as ReturnType<typeof useBoards>);

    renderControl(BACKLOG_BOARD);

    const select = screen.getByLabelText("Move to sprint");
    expect(select).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Main" })).not.toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Sprint 1" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Sprint 2" })).toBeInTheDocument();
  });

  it("moves the task to the selected sprint's first column and navigates to its ticket URL", async () => {
    vi.mocked(useBoards).mockReturnValue({
      data: [BACKLOG_BOARD, SPRINT_1],
    } as ReturnType<typeof useBoards>);
    vi.mocked(boardColumnsApi.listBoardColumns).mockResolvedValue([
      { id: "col-todo", boardId: SPRINT_1.id, label: "Todo", position: 0, createdAt: "" },
      { id: "col-done", boardId: SPRINT_1.id, label: "Done", position: 1, createdAt: "" },
    ]);
    updateTaskMutate.mockImplementation((_input, options) => options?.onSuccess?.());
    const user = userEvent.setup();
    renderControl(BACKLOG_BOARD);

    await user.selectOptions(screen.getByLabelText("Move to sprint"), "Sprint 1");

    await waitFor(() => expect(boardColumnsApi.listBoardColumns).toHaveBeenCalledWith(SPRINT_1.id));
    expect(updateTaskMutate).toHaveBeenCalledWith(
      { id: "task-1", input: { columnId: "col-todo" } },
      expect.objectContaining({ onSuccess: expect.any(Function), onError: expect.any(Function) }),
    );
    await screen.findByText("Landed on: TP/Sprint 1/TP-1");
  });

  it("offers the workspace's backlog board when the task is on a kanban board", () => {
    vi.mocked(useBoards).mockReturnValue({
      data: [BACKLOG_BOARD, MAIN_BOARD],
    } as ReturnType<typeof useBoards>);

    renderControl(MAIN_BOARD);

    const select = screen.getByLabelText("Move to Backlog");
    expect(select).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Backlog" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Main" })).not.toBeInTheDocument();
  });

  it("offers the workspace's backlog board when the task is on a sprint board", () => {
    vi.mocked(useBoards).mockReturnValue({
      data: [BACKLOG_BOARD, SPRINT_1],
    } as ReturnType<typeof useBoards>);

    renderControl(SPRINT_1);

    const select = screen.getByLabelText("Move to Backlog");
    expect(select).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Backlog" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Sprint 1" })).not.toBeInTheDocument();
  });

  it("renders nothing when there is no eligible target board", () => {
    vi.mocked(useBoards).mockReturnValue({ data: [SPRINT_1] } as ReturnType<typeof useBoards>);

    const { container } = renderControl(SPRINT_1);

    expect(container).toBeEmptyDOMElement();
  });

  it("re-enables the select after a successful move instead of staying stuck on \"Moving…\"", async () => {
    // Regression test: the parent route only changes its :boardName param on a
    // successful move (TaskDetailPage doesn't unmount), so MoveTaskControl must
    // reset its own isMoving state in the mutation's onSuccess, not rely on
    // unmounting to clear it.
    vi.mocked(useBoards).mockReturnValue({
      data: [BACKLOG_BOARD, SPRINT_1],
    } as ReturnType<typeof useBoards>);
    vi.mocked(boardColumnsApi.listBoardColumns).mockResolvedValue([
      { id: "col-todo", boardId: SPRINT_1.id, label: "Todo", position: 0, createdAt: "" },
    ]);
    updateTaskMutate.mockImplementation((_input, options) => options?.onSuccess?.());
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/"]}>
        <MoveTaskControl task={TASK} currentBoard={BACKLOG_BOARD} workspaceKey="TP" />
      </MemoryRouter>,
    );

    const select = screen.getByLabelText("Move to sprint");
    await user.selectOptions(select, "Sprint 1");

    await waitFor(() => expect(select).not.toBeDisabled());
  });

  it("shows an error message when the target board's columns fail to load", async () => {
    vi.mocked(useBoards).mockReturnValue({
      data: [BACKLOG_BOARD, SPRINT_1],
    } as ReturnType<typeof useBoards>);
    vi.mocked(boardColumnsApi.listBoardColumns).mockRejectedValue(new Error("boom"));
    const user = userEvent.setup();
    renderControl(BACKLOG_BOARD);

    await user.selectOptions(screen.getByLabelText("Move to sprint"), "Sprint 1");

    await screen.findByText("Failed to move the task.");
    expect(updateTaskMutate).not.toHaveBeenCalled();
  });
});
