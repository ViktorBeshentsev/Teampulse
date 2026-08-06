import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { BoardColumn, Task } from "@teampulse/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCreateNote, useDeleteNote, useNotes, useUpdateNote } from "../hooks/useNotes";
import { useUpdateTask } from "../hooks/useTasks";
import { useUsers } from "../hooks/useUsers";
import { useCurrentUser } from "../hooks/useAuth";
import TaskDetailPanel from "./TaskDetailPanel";

vi.mock("../hooks/useNotes", () => ({
  useNotes: vi.fn(),
  useCreateNote: vi.fn(),
  useUpdateNote: vi.fn(),
  useDeleteNote: vi.fn(),
}));

vi.mock("../hooks/useTasks", () => ({
  useUpdateTask: vi.fn(),
}));

vi.mock("../hooks/useUsers", () => ({
  useUsers: vi.fn(),
}));

vi.mock("../hooks/useAuth", () => ({
  useCurrentUser: vi.fn(),
}));

const baseTask: Task = {
  id: "1",
  title: "Write docs",
  description: "Full task description",
  workspaceId: "ws-1",
  columnId: "col-1",
  key: "TP-1",
  priority: "high",
  createdAt: "",
  updatedAt: "",
};

const COLUMNS: BoardColumn[] = [
  { id: "col-1", boardId: "board-1", label: "In Progress", position: 1, createdAt: "" },
  { id: "col-2", boardId: "board-1", label: "Done", position: 3, createdAt: "" },
];

const USERS = [
  { id: "u1", name: "Bob", email: "bob@example.com" },
  { id: "u2", name: "Alice", email: "alice@example.com" },
];

describe("TaskDetailPanel", () => {
  const updateTaskMutate = vi.fn();

  beforeEach(() => {
    updateTaskMutate.mockReset();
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
    vi.mocked(useUpdateTask).mockReturnValue({ mutate: updateTaskMutate } as ReturnType<typeof useUpdateTask>);
    vi.mocked(useUsers).mockReturnValue({ data: USERS } as ReturnType<typeof useUsers>);
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "u1", name: "Bob", email: "bob@example.com" },
    } as ReturnType<typeof useCurrentUser>);
  });

  it("renders the task's key, title, status, priority, assignee, and description exactly once each", () => {
    render(<TaskDetailPanel task={{ ...baseTask, assigneeId: "u2" }} columns={COLUMNS} onClose={() => {}} />);

    expect(screen.getByText("TP-1")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Write docs" })).toBeInTheDocument();
    expect(screen.getByLabelText("Status")).toHaveValue("col-1");
    expect(screen.getByText("high")).toBeInTheDocument();
    expect(screen.getByLabelText("Priority")).toHaveValue("high");
    expect(screen.getByLabelText("Assignee")).toHaveValue("u2");
    expect(screen.getByText("Full task description")).toBeInTheDocument();
  });

  it("hides the status control when no columns are given", () => {
    render(<TaskDetailPanel task={baseTask} columns={[]} onClose={() => {}} />);

    expect(screen.queryByLabelText("Status")).not.toBeInTheDocument();
  });

  it("shows Unassigned as the selected option when there is no assignee", () => {
    render(<TaskDetailPanel task={baseTask} columns={COLUMNS} onClose={() => {}} />);

    expect(screen.getByLabelText("Assignee")).toHaveValue("");
  });

  it("renders the embedded NotesSection", () => {
    render(<TaskDetailPanel task={baseTask} columns={COLUMNS} onClose={() => {}} />);

    expect(screen.getByRole("heading", { name: "Notes" })).toBeInTheDocument();
  });

  it("closes when the close button is clicked", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<TaskDetailPanel task={baseTask} columns={COLUMNS} onClose={onClose} />);

    await user.click(screen.getByRole("button", { name: "Close" }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("updates story points via the picker", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={baseTask} columns={COLUMNS} onClose={() => {}} />);

    await user.click(screen.getByRole("button", { name: "3" }));

    expect(updateTaskMutate).toHaveBeenCalledWith({ id: "1", input: { storyPoints: 3 } });
  });

  it("sends an explicit null to clear story points", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={{ ...baseTask, storyPoints: 5 }} columns={COLUMNS} onClose={() => {}} />);

    await user.click(screen.getByRole("button", { name: "None" }));

    expect(updateTaskMutate).toHaveBeenCalledWith({ id: "1", input: { storyPoints: null } });
  });

  it("reassigns the task via the assignee select", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={baseTask} columns={COLUMNS} onClose={() => {}} />);

    await user.selectOptions(screen.getByLabelText("Assignee"), "u2");

    expect(updateTaskMutate).toHaveBeenCalledWith({ id: "1", input: { assigneeId: "u2" } });
  });

  it("sends an explicit null to unassign", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={{ ...baseTask, assigneeId: "u2" }} columns={COLUMNS} onClose={() => {}} />);

    await user.selectOptions(screen.getByLabelText("Assignee"), "");

    expect(updateTaskMutate).toHaveBeenCalledWith({ id: "1", input: { assigneeId: null } });
  });

  it("updates priority via the priority select", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={baseTask} columns={COLUMNS} onClose={() => {}} />);

    await user.selectOptions(screen.getByLabelText("Priority"), "urgent");

    expect(updateTaskMutate).toHaveBeenCalledWith({ id: "1", input: { priority: "urgent" } });
  });

  it("updates the column/status via the status select", async () => {
    const user = userEvent.setup();
    render(<TaskDetailPanel task={baseTask} columns={COLUMNS} onClose={() => {}} />);

    await user.selectOptions(screen.getByLabelText("Status"), "col-2");

    expect(updateTaskMutate).toHaveBeenCalledWith({ id: "1", input: { columnId: "col-2" } });
  });
});
