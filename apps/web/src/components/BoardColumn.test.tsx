import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { BoardColumn as BoardColumnType, Task } from "@teampulse/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCurrentUser } from "../hooks/useAuth";
import { useTask } from "../hooks/useTasks";
import { useUsers } from "../hooks/useUsers";
import { useCreateGithubIssue, usePrStatus } from "../hooks/useGithubIntegration";
import BoardColumn from "./BoardColumn";

vi.mock("../hooks/useTasks", () => ({
  useTask: vi.fn(),
}));

vi.mock("../hooks/useUsers", () => ({
  useUsers: vi.fn(),
}));

vi.mock("../hooks/useGithubIntegration", () => ({
  useCreateGithubIssue: vi.fn(),
  usePrStatus: vi.fn(),
}));

vi.mock("../hooks/useAuth", () => ({
  useCurrentUser: vi.fn(),
}));

const todoColumn: BoardColumnType = { id: "col-1", boardId: "board-1", label: "Todo", position: 0, createdAt: "" };

const baseTask: Task = {
  id: "1",
  title: "Write docs",
  workspaceId: "ws-1",
  columnId: "col-1",
  key: "TP-1",
  priority: "medium",
  createdAt: "",
  updatedAt: "",
};

describe("BoardColumn", () => {
  const onOpenTask = vi.fn();

  beforeEach(() => {
    onOpenTask.mockReset();
    vi.mocked(useTask).mockReturnValue({ data: undefined } as ReturnType<typeof useTask>);
    vi.mocked(useUsers).mockReturnValue({
      data: [{ id: "u1", name: "Alice", email: "alice@example.com" }],
    } as ReturnType<typeof useUsers>);
    vi.mocked(useCreateGithubIssue).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as ReturnType<typeof useCreateGithubIssue>);
    vi.mocked(usePrStatus).mockReturnValue({ data: undefined } as ReturnType<typeof usePrStatus>);
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "u1", name: "Admin", email: "admin@example.com", role: "admin" },
    } as ReturnType<typeof useCurrentUser>);
  });

  it("renders the column label and task count", () => {
    render(<BoardColumn column={todoColumn} tasks={[baseTask]} onOpenTask={onOpenTask} />);

    expect(screen.getByText("Todo", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
  });

  it("renders zero as the count for an empty column", () => {
    render(<BoardColumn column={todoColumn} tasks={[]} onOpenTask={onOpenTask} />);

    expect(screen.getByText("0")).toBeInTheDocument();
  });

  it("resolves and renders the assignee name via useUsers", () => {
    render(
      <BoardColumn column={todoColumn} tasks={[{ ...baseTask, assigneeId: "u1" }]} onOpenTask={onOpenTask} />,
    );

    expect(screen.getByTitle("Alice")).toBeInTheDocument();
  });

  it("resolves and renders the assignee's avatar image via useUsers", () => {
    vi.mocked(useUsers).mockReturnValue({
      data: [{ id: "u1", name: "Alice", email: "alice@example.com", avatarUrl: "/uploads/abc.png" }],
    } as ReturnType<typeof useUsers>);

    render(
      <BoardColumn column={todoColumn} tasks={[{ ...baseTask, assigneeId: "u1" }]} onOpenTask={onOpenTask} />,
    );

    expect(screen.getByRole("img", { name: "Alice" })).toHaveAttribute("src", "/uploads/abc.png");
  });

  it("calls onOpenTask with the task key when a card is opened", async () => {
    const user = userEvent.setup();
    render(<BoardColumn column={todoColumn} tasks={[baseTask]} onOpenTask={onOpenTask} />);

    await user.click(screen.getByText("Write docs"));

    expect(onOpenTask).toHaveBeenCalledWith("TP-1");
  });
});
