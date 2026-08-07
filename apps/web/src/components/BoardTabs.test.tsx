import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as boardsApi from "../api/boards";
import BoardTabs, { reorderBoards } from "./BoardTabs";

vi.mock("../api/boards");

const BOARDS = [
  { id: "board-1", workspaceId: "ws-1", name: "Main", type: "kanban" as const, position: 0, createdAt: "", updatedAt: "" },
  { id: "board-2", workspaceId: "ws-1", name: "Backlog", type: "backlog" as const, position: 1, createdAt: "", updatedAt: "" },
];

function renderTabs(activeBoardId = "board-1") {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/workspace/TP/board/Main"]}>
        <Routes>
          <Route
            path="/workspace/:workspaceKey/board/:boardName"
            element={<BoardTabs workspaceId="ws-1" workspaceKey="TP" activeBoardId={activeBoardId} />}
          />
          <Route path="/workspace/TP/board/Backlog" element={<div>On Backlog</div>} />
          <Route path="/" element={<div>Redirected home</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("BoardTabs", () => {
  beforeEach(() => {
    vi.mocked(boardsApi.listBoards).mockReset();
    vi.mocked(boardsApi.createBoard).mockReset();
    vi.mocked(boardsApi.deleteBoard).mockReset();
    vi.mocked(boardsApi.listBoards).mockResolvedValue(BOARDS);
    vi.mocked(boardsApi.createBoard).mockResolvedValue({
      id: "board-3",
      workspaceId: "ws-1",
      name: "New Board",
      type: "kanban",
      position: 2,
      createdAt: "",
      updatedAt: "",
    });
    vi.mocked(boardsApi.deleteBoard).mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders a tab per board", async () => {
    renderTabs();

    expect(await screen.findByRole("button", { name: "Main" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Backlog" })).toBeInTheDocument();
  });

  it("never renders a tab for a sprint-type board — those are reached only via the sidebar tree", async () => {
    vi.mocked(boardsApi.listBoards).mockResolvedValue([
      ...BOARDS,
      {
        id: "board-sprint",
        workspaceId: "ws-1",
        name: "2026Q1S1",
        type: "sprint" as const,
        position: 2,
        createdAt: "",
        updatedAt: "",
      },
    ]);
    renderTabs();

    await screen.findByRole("button", { name: "Main" });
    expect(screen.queryByRole("button", { name: "2026Q1S1" })).not.toBeInTheDocument();
  });

  it("navigates to the selected board's own workspace-key/board-name URL", async () => {
    const user = userEvent.setup();
    renderTabs();
    await screen.findByRole("button", { name: "Main" });

    await user.click(screen.getByRole("button", { name: "Backlog" }));

    expect(await screen.findByText("On Backlog")).toBeInTheDocument();
  });

  it("offers a type choice and defaults to kanban when the workspace has no backlog board yet", async () => {
    vi.mocked(boardsApi.listBoards).mockResolvedValue([BOARDS[0]]);
    const user = userEvent.setup();
    renderTabs();
    await screen.findByRole("button", { name: "Main" });

    await user.click(screen.getByRole("button", { name: "New board" }));
    expect(screen.getByRole("group", { name: "Board type" })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Name"), "Sprint 1");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(boardsApi.createBoard).toHaveBeenCalledWith("ws-1", { name: "Sprint 1", type: "kanban" });
  });

  it("creates a board with the backlog type when selected", async () => {
    vi.mocked(boardsApi.listBoards).mockResolvedValue([BOARDS[0]]);
    const user = userEvent.setup();
    renderTabs();
    await screen.findByRole("button", { name: "Main" });

    await user.click(screen.getByRole("button", { name: "New board" }));
    await user.type(screen.getByLabelText("Name"), "Sprint 1");
    await user.click(screen.getByRole("button", { name: "backlog" }));
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(boardsApi.createBoard).toHaveBeenCalledWith("ws-1", { name: "Sprint 1", type: "backlog" });
  });

  it("hides the type choice and forces kanban once the workspace already has a backlog board", async () => {
    const user = userEvent.setup();
    renderTabs();
    await screen.findByRole("button", { name: "Main" });

    await user.click(screen.getByRole("button", { name: "New board" }));
    expect(screen.queryByRole("group", { name: "Board type" })).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Name"), "Sprint 1");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(boardsApi.createBoard).toHaveBeenCalledWith("ws-1", { name: "Sprint 1", type: "kanban" });
  });

  it("deletes a board after the user confirms", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    renderTabs();
    await screen.findByRole("button", { name: "Main" });

    await user.click(screen.getByRole("button", { name: 'Delete board "Backlog"' }));

    expect(boardsApi.deleteBoard).toHaveBeenCalledWith("board-2");
  });

  it("does not delete when the user cancels the confirmation", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const user = userEvent.setup();
    renderTabs();
    await screen.findByRole("button", { name: "Main" });

    await user.click(screen.getByRole("button", { name: 'Delete board "Backlog"' }));

    expect(boardsApi.deleteBoard).not.toHaveBeenCalled();
  });

  it("navigates home after deleting the active board when none remain", async () => {
    vi.mocked(boardsApi.listBoards).mockResolvedValue([BOARDS[0]]);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    renderTabs("board-1");
    await screen.findByRole("button", { name: "Main" });

    await user.click(screen.getByRole("button", { name: 'Delete board "Main"' }));

    expect(await screen.findByText("Redirected home")).toBeInTheDocument();
  });
});

const THREE_BOARDS = [
  { id: "a", workspaceId: "ws-1", name: "A", type: "kanban" as const, position: 0, createdAt: "", updatedAt: "" },
  { id: "b", workspaceId: "ws-1", name: "B", type: "kanban" as const, position: 1, createdAt: "", updatedAt: "" },
  { id: "c", workspaceId: "ws-1", name: "C", type: "kanban" as const, position: 2, createdAt: "", updatedAt: "" },
];

describe("reorderBoards", () => {
  it("returns null when dropped on itself", () => {
    expect(reorderBoards(THREE_BOARDS, "a", "a")).toBeNull();
  });

  it("returns null when either id is not found", () => {
    expect(reorderBoards(THREE_BOARDS, "missing", "a")).toBeNull();
    expect(reorderBoards(THREE_BOARDS, "a", "missing")).toBeNull();
  });

  it("moves a board later in the list", () => {
    const result = reorderBoards(THREE_BOARDS, "a", "c");
    expect(result?.map((board) => board.id)).toEqual(["b", "c", "a"]);
  });

  it("moves a board earlier in the list", () => {
    const result = reorderBoards(THREE_BOARDS, "c", "a");
    expect(result?.map((board) => board.id)).toEqual(["c", "a", "b"]);
  });
});
