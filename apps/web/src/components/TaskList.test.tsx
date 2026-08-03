import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Task } from "@teampulse/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDeleteTask, useUpdateTask } from "../hooks/useTasks";
import TaskList from "./TaskList";

vi.mock("../hooks/useTasks", () => ({
  useUpdateTask: vi.fn(),
  useDeleteTask: vi.fn(),
}));

const baseTask: Task = {
  id: "1",
  title: "Write docs",
  status: "todo",
  priority: "medium",
  createdAt: "",
  updatedAt: "",
};

describe("TaskList", () => {
  const updateMutate = vi.fn();
  const deleteMutate = vi.fn();

  beforeEach(() => {
    updateMutate.mockReset();
    deleteMutate.mockReset();
    vi.mocked(useUpdateTask).mockReturnValue({ mutate: updateMutate } as ReturnType<typeof useUpdateTask>);
    vi.mocked(useDeleteTask).mockReturnValue({
      mutate: deleteMutate,
      isPending: false,
    } as ReturnType<typeof useDeleteTask>);
  });

  it("shows an empty state when there are no tasks", () => {
    render(<TaskList tasks={[]} />);

    expect(screen.getByText("No tasks yet.")).toBeInTheDocument();
  });

  it("renders each task with its title and description", () => {
    render(<TaskList tasks={[{ ...baseTask, description: "Details" }]} />);

    expect(screen.getByText("Write docs")).toBeInTheDocument();
    expect(screen.getByText("Details")).toBeInTheDocument();
  });

  it("renders the assignee when present", () => {
    render(<TaskList tasks={[{ ...baseTask, assignee: "alice" }]} />);

    expect(screen.getByText("alice")).toBeInTheDocument();
  });

  it("updates status via the select", async () => {
    const user = userEvent.setup();
    render(<TaskList tasks={[baseTask]} />);

    await user.selectOptions(screen.getAllByRole("combobox")[0], "done");

    expect(updateMutate).toHaveBeenCalledWith({ id: "1", input: { status: "done" } });
  });

  it("updates priority via the select", async () => {
    const user = userEvent.setup();
    render(<TaskList tasks={[baseTask]} />);

    await user.selectOptions(screen.getAllByRole("combobox")[1], "urgent");

    expect(updateMutate).toHaveBeenCalledWith({ id: "1", input: { priority: "urgent" } });
  });

  it("deletes a task on button click", async () => {
    const user = userEvent.setup();
    render(<TaskList tasks={[baseTask]} />);

    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(deleteMutate).toHaveBeenCalledWith("1");
  });

  it("disables the delete button while a delete is pending", () => {
    vi.mocked(useDeleteTask).mockReturnValue({
      mutate: deleteMutate,
      isPending: true,
    } as ReturnType<typeof useDeleteTask>);

    render(<TaskList tasks={[baseTask]} />);

    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
  });
});
