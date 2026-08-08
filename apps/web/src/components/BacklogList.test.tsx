import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Task } from "@teampulse/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useTask } from "../hooks/useTasks";
import { useUsers } from "../hooks/useUsers";
import BacklogList from "./BacklogList";

vi.mock("../hooks/useTasks", () => ({
  useTask: vi.fn(),
}));

vi.mock("../hooks/useUsers", () => ({
  useUsers: vi.fn(),
}));

const baseTask: Task = {
  id: "1",
  title: "Write docs",
  workspaceId: "ws-1",
  columnId: "col-backlog",
  key: "TP-1",
  priority: "medium",
  createdAt: "",
  updatedAt: "",
};

describe("BacklogList", () => {
  const onOpenTask = vi.fn();

  beforeEach(() => {
    onOpenTask.mockReset();
    vi.mocked(useTask).mockReturnValue({ data: undefined } as ReturnType<typeof useTask>);
    vi.mocked(useUsers).mockReturnValue({
      data: [{ id: "u1", name: "Alice Smith", email: "alice@example.com" }],
    } as ReturnType<typeof useUsers>);
  });

  it("shows an empty state when there are no tasks", () => {
    render(<BacklogList tasks={[]} onOpenTask={onOpenTask} />);

    expect(screen.getByText("No tasks yet.")).toBeInTheDocument();
  });

  it("renders each task's key, title, and priority", () => {
    render(<BacklogList tasks={[baseTask]} onOpenTask={onOpenTask} />);

    expect(screen.getByText("TP-1")).toBeInTheDocument();
    expect(screen.getByText("Write docs")).toBeInTheDocument();
    expect(screen.getByText("medium")).toBeInTheDocument();
  });

  it("renders a story points badge when set", () => {
    render(<BacklogList tasks={[{ ...baseTask, storyPoints: 8 }]} onOpenTask={onOpenTask} />);

    expect(screen.getByText("8 pts")).toBeInTheDocument();
  });

  it("renders a 0 pts badge when unset", () => {
    render(<BacklogList tasks={[baseTask]} onOpenTask={onOpenTask} />);

    expect(screen.getByText("0 pts")).toBeInTheDocument();
  });

  it("resolves and renders the assignee initials via useUsers", () => {
    render(<BacklogList tasks={[{ ...baseTask, assigneeId: "u1" }]} onOpenTask={onOpenTask} />);

    expect(screen.getByTitle("Alice Smith")).toHaveTextContent("AS");
  });

  it("renders the assignee's avatar image when they have one", () => {
    vi.mocked(useUsers).mockReturnValue({
      data: [{ id: "u1", name: "Alice Smith", email: "alice@example.com", avatarUrl: "/uploads/abc.png" }],
    } as ReturnType<typeof useUsers>);

    render(<BacklogList tasks={[{ ...baseTask, assigneeId: "u1" }]} onOpenTask={onOpenTask} />);

    expect(screen.getByRole("img", { name: "Alice Smith" })).toHaveAttribute("src", "/uploads/abc.png");
  });

  it("shows Unassigned when there is no assignee", () => {
    render(<BacklogList tasks={[baseTask]} onOpenTask={onOpenTask} />);

    expect(screen.getByText("Unassigned")).toBeInTheDocument();
  });

  it("calls onOpenTask when a row is clicked", async () => {
    const user = userEvent.setup();
    render(<BacklogList tasks={[baseTask]} onOpenTask={onOpenTask} />);

    await user.click(screen.getByText("Write docs"));

    expect(onOpenTask).toHaveBeenCalledWith("TP-1");
  });

  it("calls onOpenTask when a row is activated via keyboard", async () => {
    const user = userEvent.setup();
    render(<BacklogList tasks={[baseTask]} onOpenTask={onOpenTask} />);

    screen.getByRole("button").focus();
    await user.keyboard("{Enter}");

    expect(onOpenTask).toHaveBeenCalledWith("TP-1");
  });

  it("renders the parent's key and title above a subtask's own row", () => {
    vi.mocked(useTask).mockReturnValue({
      data: { ...baseTask, id: "parent-1", key: "TP-5", title: "Fix Branching Activity" },
    } as ReturnType<typeof useTask>);

    render(<BacklogList tasks={[{ ...baseTask, parentTaskId: "parent-1" }]} onOpenTask={onOpenTask} />);

    expect(screen.getByText("TP-5 Fix Branching Activity")).toBeInTheDocument();
  });
});
