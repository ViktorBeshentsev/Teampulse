import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Task } from "@teampulse/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useUpdateTask } from "../hooks/useTasks";
import { useUsers } from "../hooks/useUsers";
import { useCreateGithubIssue, usePrStatus } from "../hooks/useGithubIntegration";
import BoardColumn from "./BoardColumn";

vi.mock("../hooks/useTasks", () => ({
  useUpdateTask: vi.fn(),
}));

vi.mock("../hooks/useUsers", () => ({
  useUsers: vi.fn(),
}));

vi.mock("../hooks/useGithubIntegration", () => ({
  useCreateGithubIssue: vi.fn(),
  usePrStatus: vi.fn(),
}));

const baseTask: Task = {
  id: "1",
  title: "Write docs",
  status: "todo",
  priority: "medium",
  createdAt: "",
  updatedAt: "",
};

describe("BoardColumn", () => {
  const onOpenTask = vi.fn();

  beforeEach(() => {
    onOpenTask.mockReset();
    vi.mocked(useUpdateTask).mockReturnValue({ mutate: vi.fn() } as ReturnType<typeof useUpdateTask>);
    vi.mocked(useUsers).mockReturnValue({
      data: [{ id: "u1", name: "Alice", email: "alice@example.com" }],
    } as ReturnType<typeof useUsers>);
    vi.mocked(useCreateGithubIssue).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as ReturnType<typeof useCreateGithubIssue>);
    vi.mocked(usePrStatus).mockReturnValue({ data: undefined } as ReturnType<typeof usePrStatus>);
  });

  it("renders the status label and task count", () => {
    render(<BoardColumn status="todo" tasks={[baseTask]} onOpenTask={onOpenTask} />);

    expect(screen.getByText("todo", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
  });

  it("renders zero as the count for an empty column", () => {
    render(<BoardColumn status="todo" tasks={[]} onOpenTask={onOpenTask} />);

    expect(screen.getByText("0")).toBeInTheDocument();
  });

  it("resolves and renders the assignee name via useUsers", () => {
    render(
      <BoardColumn status="todo" tasks={[{ ...baseTask, assigneeId: "u1" }]} onOpenTask={onOpenTask} />,
    );

    expect(screen.getByTitle("Alice")).toBeInTheDocument();
  });

  it("calls onOpenTask with the task id when a card is opened", async () => {
    const user = userEvent.setup();
    render(<BoardColumn status="todo" tasks={[baseTask]} onOpenTask={onOpenTask} />);

    await user.click(screen.getByText("Write docs"));

    expect(onOpenTask).toHaveBeenCalledWith("1");
  });
});
