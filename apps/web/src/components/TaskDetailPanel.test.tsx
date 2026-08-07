import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { Board, BoardColumn, Task } from "@teampulse/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCreateNote, useDeleteNote, useNotes, useUpdateNote } from "../hooks/useNotes";
import { useUpdateTask } from "../hooks/useTasks";
import { useUsers } from "../hooks/useUsers";
import { useCurrentUser } from "../hooks/useAuth";
import { useBoards } from "../hooks/useBoards";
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

vi.mock("../hooks/useBoards", () => ({
  useBoards: vi.fn(),
}));

// MDXEditor renders a contentEditable toolbar-heavy DOM that jsdom can't
// meaningfully drive; a plain textarea keeps these tests focused on this
// component's own wiring instead of the editor's internals (this also
// covers the MarkdownEditor NotesSection renders inside the same panel).
vi.mock("./MarkdownEditor", () => ({
  default: ({
    value,
    onChange,
    placeholder,
  }: {
    value: string;
    onChange: (markdown: string) => void;
    placeholder?: string;
  }) => (
    <textarea
      aria-label={placeholder}
      placeholder={placeholder}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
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

const BOARD: Board = {
  id: "board-1",
  workspaceId: "ws-1",
  name: "Sprint 1",
  type: "kanban",
  position: 0,
  createdAt: "",
  updatedAt: "",
};

const WORKSPACE_KEY = "TP";

const USERS = [
  { id: "u1", name: "Bob", email: "bob@example.com" },
  { id: "u2", name: "Alice", email: "alice@example.com" },
];

function renderPanel(props: Partial<React.ComponentProps<typeof TaskDetailPanel>> = {}) {
  return render(
    <MemoryRouter>
      <TaskDetailPanel
        task={baseTask}
        columns={COLUMNS}
        board={BOARD}
        workspaceKey={WORKSPACE_KEY}
        onBack={() => {}}
        {...props}
      />
    </MemoryRouter>,
  );
}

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
    // No sibling boards by default — MoveTaskControl renders nothing, same
    // as every test here that isn't specifically exercising the move flow.
    vi.mocked(useBoards).mockReturnValue({ data: [BOARD] } as ReturnType<typeof useBoards>);
  });

  it("renders the task's key, title, status, priority, assignee, and description exactly once each", () => {
    renderPanel({ task: { ...baseTask, assigneeId: "u2" } });

    expect(screen.getByText("TP-1")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Write docs" })).toBeInTheDocument();
    expect(screen.getByLabelText("Status")).toHaveValue("col-1");
    expect(screen.getByText("high")).toBeInTheDocument();
    expect(screen.getByLabelText("Priority")).toHaveValue("high");
    expect(screen.getByLabelText("Assignee")).toHaveValue("u2");
    expect(screen.getByText("Full task description")).toBeInTheDocument();
  });

  it("hides the status control when no columns are given", () => {
    renderPanel({ columns: [] });

    expect(screen.queryByLabelText("Status")).not.toBeInTheDocument();
  });

  it("shows Unassigned as the selected option when there is no assignee", () => {
    renderPanel();

    expect(screen.getByLabelText("Assignee")).toHaveValue("");
  });

  it("renders the embedded NotesSection", () => {
    renderPanel();

    expect(screen.getByRole("heading", { name: "Notes" })).toBeInTheDocument();
  });

  it("navigates back when the back-to-board button is clicked", async () => {
    const onBack = vi.fn();
    const user = userEvent.setup();
    renderPanel({ onBack });

    await user.click(screen.getByRole("button", { name: "Back to board" }));

    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("updates story points via the select", async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.selectOptions(screen.getByLabelText("Story points"), "3");

    expect(updateTaskMutate).toHaveBeenCalledWith({ id: "1", input: { storyPoints: 3 } });
  });

  it("sends an explicit null to clear story points", async () => {
    const user = userEvent.setup();
    renderPanel({ task: { ...baseTask, storyPoints: 5 } });

    await user.selectOptions(screen.getByLabelText("Story points"), "None");

    expect(updateTaskMutate).toHaveBeenCalledWith({ id: "1", input: { storyPoints: null } });
  });

  it("reassigns the task via the assignee select", async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.selectOptions(screen.getByLabelText("Assignee"), "u2");

    expect(updateTaskMutate).toHaveBeenCalledWith({ id: "1", input: { assigneeId: "u2" } });
  });

  it("sends an explicit null to unassign", async () => {
    const user = userEvent.setup();
    renderPanel({ task: { ...baseTask, assigneeId: "u2" } });

    await user.selectOptions(screen.getByLabelText("Assignee"), "");

    expect(updateTaskMutate).toHaveBeenCalledWith({ id: "1", input: { assigneeId: null } });
  });

  it("updates priority via the priority select", async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.selectOptions(screen.getByLabelText("Priority"), "urgent");

    expect(updateTaskMutate).toHaveBeenCalledWith({ id: "1", input: { priority: "urgent" } });
  });

  it("updates the column/status via the status select", async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.selectOptions(screen.getByLabelText("Status"), "col-2");

    expect(updateTaskMutate).toHaveBeenCalledWith({ id: "1", input: { columnId: "col-2" } });
  });

  it("renders a move-to-backlog control when the workspace has a backlog board", () => {
    vi.mocked(useBoards).mockReturnValue({
      data: [BOARD, { ...BOARD, id: "board-backlog", name: "Backlog", type: "backlog" }],
    } as ReturnType<typeof useBoards>);

    renderPanel();

    expect(screen.getByLabelText("Move to Backlog")).toBeInTheDocument();
  });

  it("edits and saves the description, exiting edit mode on success", async () => {
    updateTaskMutate.mockImplementation((_input, options) => options?.onSuccess?.());
    const user = userEvent.setup();
    renderPanel();

    await user.click(screen.getByRole("button", { name: "Edit description" }));
    const editor = screen.getByLabelText("Add a description");
    expect(editor).toHaveValue("Full task description");
    await user.clear(editor);
    await user.type(editor, "Updated description");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(updateTaskMutate).toHaveBeenCalledWith(
      { id: "1", input: { description: "Updated description" } },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
    expect(screen.queryByLabelText("Add a description")).not.toBeInTheDocument();
  });

  it("discards changes when description editing is cancelled", async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.click(screen.getByRole("button", { name: "Edit description" }));
    await user.type(screen.getByLabelText("Add a description"), " more");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(updateTaskMutate).not.toHaveBeenCalled();
    expect(screen.getByText("Full task description")).toBeInTheDocument();
  });

  it("shows an add-description affordance when there is no description", async () => {
    const user = userEvent.setup();
    renderPanel({ task: { ...baseTask, description: undefined } });

    expect(screen.queryByRole("button", { name: "Edit description" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "+ Add description" }));

    expect(screen.getByLabelText("Add a description")).toHaveValue("");
  });
});
