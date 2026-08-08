import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Task } from "@teampulse/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCurrentUser } from "../hooks/useAuth";
import { useTask } from "../hooks/useTasks";
import { useCreateGithubIssue, usePrStatus } from "../hooks/useGithubIntegration";
import TaskCard from "./TaskCard";

vi.mock("../hooks/useTasks", () => ({
  useTask: vi.fn(),
}));

vi.mock("../hooks/useGithubIntegration", () => ({
  useCreateGithubIssue: vi.fn(),
  usePrStatus: vi.fn(),
}));

vi.mock("../hooks/useAuth", () => ({
  useCurrentUser: vi.fn(),
}));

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

describe("TaskCard", () => {
  const onOpen = vi.fn();

  beforeEach(() => {
    onOpen.mockReset();
    vi.mocked(useTask).mockReturnValue({ data: undefined } as ReturnType<typeof useTask>);
    vi.mocked(useCreateGithubIssue).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as ReturnType<typeof useCreateGithubIssue>);
    vi.mocked(usePrStatus).mockReturnValue({ data: undefined } as ReturnType<typeof usePrStatus>);
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "u1", name: "Admin", email: "admin@example.com", role: "admin" },
    } as ReturnType<typeof useCurrentUser>);
  });

  it("renders the task key, title, and priority", () => {
    render(<TaskCard task={baseTask} onOpen={onOpen} />);

    expect(screen.getByText("TP-1")).toBeInTheDocument();
    expect(screen.getByText("Write docs")).toBeInTheDocument();
    expect(screen.getByText("medium")).toBeInTheDocument();
  });

  it("renders a story points badge when set", () => {
    render(<TaskCard task={{ ...baseTask, storyPoints: 5 }} onOpen={onOpen} />);

    expect(screen.getByText("5 pts")).toBeInTheDocument();
  });

  it("renders a 0 pts badge when unset", () => {
    render(<TaskCard task={baseTask} onOpen={onOpen} />);

    expect(screen.getByText("0 pts")).toBeInTheDocument();
  });

  it("renders the assignee initials when a name is given", () => {
    render(<TaskCard task={baseTask} assigneeName="Alice Smith" onOpen={onOpen} />);

    expect(screen.getByTitle("Alice Smith")).toHaveTextContent("AS");
  });

  it("renders the assignee's avatar image when assigneeAvatarUrl is given", () => {
    render(
      <TaskCard
        task={baseTask}
        assigneeName="Alice Smith"
        assigneeAvatarUrl="/uploads/abc.png"
        onOpen={onOpen}
      />,
    );

    expect(screen.getByRole("img", { name: "Alice Smith" })).toHaveAttribute("src", "/uploads/abc.png");
  });

  it("shows Unassigned when there is no assignee name", () => {
    render(<TaskCard task={baseTask} onOpen={onOpen} />);

    expect(screen.getByText("Unassigned")).toBeInTheDocument();
  });

  it("calls onOpen when the card body is clicked", async () => {
    const user = userEvent.setup();
    render(<TaskCard task={baseTask} onOpen={onOpen} />);

    await user.click(screen.getByText("Write docs"));

    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("renders a drag handle separate from the card body", () => {
    render(<TaskCard task={baseTask} onOpen={onOpen} />);

    expect(screen.getByLabelText("Drag task")).toBeInTheDocument();
    expect(screen.getByTestId("drag-handle")).toBeInTheDocument();
  });

  it("renders the parent's key and title above a subtask's own card", () => {
    vi.mocked(useTask).mockReturnValue({
      data: { ...baseTask, id: "parent-1", key: "TP-5", title: "Fix Branching Activity" },
    } as ReturnType<typeof useTask>);

    render(<TaskCard task={{ ...baseTask, parentTaskId: "parent-1" }} onOpen={onOpen} />);

    expect(screen.getByText("TP-5 Fix Branching Activity")).toBeInTheDocument();
  });

  it("renders no parent header for a task that isn't a subtask", () => {
    render(<TaskCard task={baseTask} onOpen={onOpen} />);

    expect(useTask).toHaveBeenCalledWith(undefined);
  });
});
