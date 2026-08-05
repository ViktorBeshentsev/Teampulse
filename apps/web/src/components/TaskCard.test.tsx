import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Task } from "@teampulse/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useUpdateTask } from "../hooks/useTasks";
import { useCreateGithubIssue, usePrStatus } from "../hooks/useGithubIntegration";
import TaskCard from "./TaskCard";

vi.mock("../hooks/useTasks", () => ({
  useUpdateTask: vi.fn(),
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

describe("TaskCard", () => {
  const updateMutate = vi.fn();
  const onOpen = vi.fn();

  beforeEach(() => {
    updateMutate.mockReset();
    onOpen.mockReset();
    vi.mocked(useUpdateTask).mockReturnValue({ mutate: updateMutate } as ReturnType<typeof useUpdateTask>);
    vi.mocked(useCreateGithubIssue).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as ReturnType<typeof useCreateGithubIssue>);
    vi.mocked(usePrStatus).mockReturnValue({ data: undefined } as ReturnType<typeof usePrStatus>);
  });

  it("renders the task title and priority", () => {
    render(<TaskCard task={baseTask} onOpen={onOpen} />);

    expect(screen.getByText("Write docs")).toBeInTheDocument();
    expect(screen.getByText("medium")).toBeInTheDocument();
  });

  it("renders the assignee initials when a name is given", () => {
    render(<TaskCard task={baseTask} assigneeName="Alice Smith" onOpen={onOpen} />);

    expect(screen.getByTitle("Alice Smith")).toHaveTextContent("AS");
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

  it("updates status via the select without triggering onOpen", async () => {
    const user = userEvent.setup();
    render(<TaskCard task={baseTask} onOpen={onOpen} />);

    await user.selectOptions(screen.getByLabelText("Status"), "done");

    expect(updateMutate).toHaveBeenCalledWith({ id: "1", input: { status: "done" } });
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("renders a drag handle separate from the card body", () => {
    render(<TaskCard task={baseTask} onOpen={onOpen} />);

    expect(screen.getByLabelText("Drag task")).toBeInTheDocument();
    expect(screen.getByTestId("drag-handle")).toBeInTheDocument();
  });
});
