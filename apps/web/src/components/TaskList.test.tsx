import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Task } from "@teampulse/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDeleteTask, useUpdateTask } from "../hooks/useTasks";
import { useUsers } from "../hooks/useUsers";
import { useCreateGithubIssue, usePrStatus } from "../hooks/useGithubIntegration";
import { useCreateNote, useDeleteNote, useNotes, useUpdateNote } from "../hooks/useNotes";
import TaskList from "./TaskList";

vi.mock("../hooks/useTasks", () => ({
  useUpdateTask: vi.fn(),
  useDeleteTask: vi.fn(),
}));

vi.mock("../hooks/useUsers", () => ({
  useUsers: vi.fn(),
}));

vi.mock("../hooks/useGithubIntegration", () => ({
  useCreateGithubIssue: vi.fn(),
  usePrStatus: vi.fn(),
}));

vi.mock("../hooks/useNotes", () => ({
  useNotes: vi.fn(),
  useCreateNote: vi.fn(),
  useUpdateNote: vi.fn(),
  useDeleteNote: vi.fn(),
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
  const createIssueMutate = vi.fn();

  beforeEach(() => {
    updateMutate.mockReset();
    deleteMutate.mockReset();
    createIssueMutate.mockReset();
    vi.mocked(useUpdateTask).mockReturnValue({ mutate: updateMutate } as ReturnType<typeof useUpdateTask>);
    vi.mocked(useDeleteTask).mockReturnValue({
      mutate: deleteMutate,
      isPending: false,
    } as ReturnType<typeof useDeleteTask>);
    vi.mocked(useUsers).mockReturnValue({
      data: [{ id: "u1", name: "Alice", email: "alice@example.com" }],
    } as ReturnType<typeof useUsers>);
    vi.mocked(useCreateGithubIssue).mockReturnValue({
      mutate: createIssueMutate,
      isPending: false,
    } as ReturnType<typeof useCreateGithubIssue>);
    vi.mocked(usePrStatus).mockReturnValue({ data: undefined } as ReturnType<typeof usePrStatus>);
    vi.mocked(useNotes).mockReturnValue({ data: [], isLoading: false } as ReturnType<typeof useNotes>);
    vi.mocked(useCreateNote).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as ReturnType<typeof useCreateNote>);
    vi.mocked(useUpdateNote).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as ReturnType<typeof useUpdateNote>);
    vi.mocked(useDeleteNote).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as ReturnType<typeof useDeleteNote>);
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

  it("renders the assignee's name when present", () => {
    render(<TaskList tasks={[{ ...baseTask, assigneeId: "u1" }]} />);

    expect(screen.getByText("Alice")).toBeInTheDocument();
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

  it("shows a Create issue button when the task has no linked issue", async () => {
    const user = userEvent.setup();
    render(<TaskList tasks={[baseTask]} />);

    await user.click(screen.getByRole("button", { name: "Create issue" }));

    expect(createIssueMutate).toHaveBeenCalledWith("1");
  });

  it("shows the issue link instead of the button once linked", () => {
    render(
      <TaskList
        tasks={[{ ...baseTask, githubIssueNumber: 42, githubIssueUrl: "https://github.com/o/r/issues/42" }]}
      />,
    );

    expect(screen.queryByRole("button", { name: "Create issue" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "#42" })).toHaveAttribute(
      "href",
      "https://github.com/o/r/issues/42",
    );
  });

  it("opens the notes section for a task when Notes is clicked", async () => {
    const user = userEvent.setup();
    render(<TaskList tasks={[baseTask]} />);

    await user.click(screen.getByRole("button", { name: "Notes" }));

    expect(screen.getByRole("heading", { name: "Notes" })).toBeInTheDocument();
  });

  it("shows the PR status badge when a linked pull request is found", () => {
    vi.mocked(usePrStatus).mockReturnValue({
      data: { state: "open", url: "https://github.com/o/r/pull/7", title: "Fix" },
    } as ReturnType<typeof usePrStatus>);

    render(
      <TaskList
        tasks={[{ ...baseTask, githubIssueNumber: 42, githubIssueUrl: "https://github.com/o/r/issues/42" }]}
      />,
    );

    expect(screen.getByRole("link", { name: "PR open" })).toHaveAttribute(
      "href",
      "https://github.com/o/r/pull/7",
    );
  });
});
