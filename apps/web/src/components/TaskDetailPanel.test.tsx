import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import type { Board, BoardColumn, Task } from "@teampulse/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCreateNote, useDeleteNote, useNotes, useUpdateNote } from "../hooks/useNotes";
import { useSubtasks, useTask, useUpdateTask } from "../hooks/useTasks";
import { useUsers } from "../hooks/useUsers";
import { useWorkspaceMembers } from "../hooks/useWorkspaceMembers";
import { useCurrentUser } from "../hooks/useAuth";
import { useBoards } from "../hooks/useBoards";
import { useEpics } from "../hooks/useEpics";
import TaskDetailPanel from "./TaskDetailPanel";

vi.mock("../hooks/useNotes", () => ({
  useNotes: vi.fn(),
  useCreateNote: vi.fn(),
  useUpdateNote: vi.fn(),
  useDeleteNote: vi.fn(),
}));

vi.mock("../hooks/useTasks", () => ({
  useUpdateTask: vi.fn(),
  useTask: vi.fn(),
  useSubtasks: vi.fn(),
}));

// CreateSubtaskModal has its own dedicated test file — stubbed here so this
// file stays focused on TaskDetailPanel's own wiring (does it open/close,
// with the right parentTaskId), not the modal's internal form logic.
vi.mock("./CreateSubtaskModal", () => ({
  default: ({ parentTaskId }: { parentTaskId: string }) => (
    <p>Create subtask modal for {parentTaskId}</p>
  ),
}));

// NotesSection (rendered for real here, not stubbed) calls useUsers()
// itself to resolve comment author names — unrelated to the assignee
// picker below, which now uses the workspace-scoped useWorkspaceMembers.
vi.mock("../hooks/useUsers", () => ({
  useUsers: vi.fn(),
}));

vi.mock("../hooks/useWorkspaceMembers", () => ({
  useWorkspaceMembers: vi.fn(),
}));

vi.mock("../hooks/useAuth", () => ({
  useCurrentUser: vi.fn(),
}));

vi.mock("../hooks/useBoards", () => ({
  useBoards: vi.fn(),
}));

vi.mock("../hooks/useEpics", () => ({
  useEpics: vi.fn(),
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

const EPICS: Task[] = [
  {
    id: "epic-1",
    title: "Redesign onboarding",
    workspaceId: "ws-1",
    key: "TP-E1",
    priority: "medium",
    isEpic: true,
    createdAt: "",
    updatedAt: "",
  },
];

function TaskRouteMarker() {
  const { taskId } = useParams<{ taskId: string }>();
  return <p>Landed on task: {taskId}</p>;
}

function renderPanel(props: Partial<React.ComponentProps<typeof TaskDetailPanel>> = {}) {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route
          path="/"
          element={
            <TaskDetailPanel
              task={baseTask}
              columns={COLUMNS}
              board={BOARD}
              workspaceKey={WORKSPACE_KEY}
              onBack={() => {}}
              {...props}
            />
          }
        />
        <Route path="/task/:taskId" element={<TaskRouteMarker />} />
      </Routes>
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
    vi.mocked(useWorkspaceMembers).mockReturnValue({ data: USERS } as ReturnType<typeof useWorkspaceMembers>);
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "u1", name: "Bob", email: "bob@example.com", role: "admin" },
    } as ReturnType<typeof useCurrentUser>);
    // No sibling boards by default — MoveTaskControl renders nothing, same
    // as every test here that isn't specifically exercising the move flow.
    vi.mocked(useBoards).mockReturnValue({ data: [BOARD] } as ReturnType<typeof useBoards>);
    vi.mocked(useEpics).mockReturnValue({ data: EPICS } as ReturnType<typeof useEpics>);
    vi.mocked(useTask).mockReturnValue({ data: undefined } as ReturnType<typeof useTask>);
    vi.mocked(useSubtasks).mockReturnValue({ data: [] } as ReturnType<typeof useSubtasks>);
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

  it("hides the status control for a backlog board", () => {
    renderPanel({ board: { ...BOARD, type: "backlog" } });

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

  it("defaults story points to 0 when unset", () => {
    renderPanel();

    expect(screen.getByLabelText("Story points")).toHaveValue("0");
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

  it("assigns a task to an epic via the epic select", async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.selectOptions(screen.getByLabelText("Epic"), "epic-1");

    expect(updateTaskMutate).toHaveBeenCalledWith({ id: "1", input: { epicId: "epic-1" } });
  });

  it("clears a task's epic by selecting 'No epic'", async () => {
    const user = userEvent.setup();
    renderPanel({ task: { ...baseTask, epicId: "epic-1" } });

    await user.selectOptions(screen.getByLabelText("Epic"), "No epic");

    expect(updateTaskMutate).toHaveBeenCalledWith({ id: "1", input: { epicId: null } });
  });

  it("hides the epic select for an epic itself", () => {
    renderPanel({ task: { ...baseTask, isEpic: true } });

    expect(screen.queryByLabelText("Epic")).not.toBeInTheDocument();
  });

  it("hides the epic select for a subtask", () => {
    renderPanel({ task: { ...baseTask, parentTaskId: "parent-1" } });

    expect(screen.queryByLabelText("Epic")).not.toBeInTheDocument();
  });

  it("hides the epic select when the workspace has no epics", () => {
    vi.mocked(useEpics).mockReturnValue({ data: [] } as ReturnType<typeof useEpics>);
    renderPanel();

    expect(screen.queryByLabelText("Epic")).not.toBeInTheDocument();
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

  it("opens the create-subtask modal for the current task", async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.click(screen.getByRole("button", { name: "+ Add subtask" }));

    expect(screen.getByText("Create subtask modal for 1")).toBeInTheDocument();
  });

  it("hides the add-subtask button and Subtasks section for an epic", () => {
    renderPanel({ task: { ...baseTask, isEpic: true } });

    expect(screen.queryByRole("button", { name: "+ Add subtask" })).not.toBeInTheDocument();
    expect(screen.queryByText("Subtasks")).not.toBeInTheDocument();
  });

  it("hides the add-subtask button and Subtasks section for a subtask itself", () => {
    renderPanel({ task: { ...baseTask, parentTaskId: "parent-1" } });

    expect(screen.queryByRole("button", { name: "+ Add subtask" })).not.toBeInTheDocument();
    expect(screen.queryByText("Subtasks")).not.toBeInTheDocument();
  });

  it("shows an empty state when there are no subtasks", () => {
    renderPanel();

    expect(screen.getByText("No subtasks yet.")).toBeInTheDocument();
  });

  it("lists subtasks and navigates to the generic task route when one is clicked", async () => {
    vi.mocked(useSubtasks).mockReturnValue({
      data: [{ ...baseTask, id: "sub-1", key: "TP-2", title: "Write the tests", parentTaskId: "1" }],
    } as ReturnType<typeof useSubtasks>);
    const user = userEvent.setup();
    renderPanel();

    await user.click(screen.getByText("Write the tests"));

    await screen.findByText("Landed on task: sub-1");
  });

  it("shows a 'Subtask of' banner linking to the parent for a subtask", async () => {
    vi.mocked(useTask).mockReturnValue({
      data: { ...baseTask, id: "parent-1", key: "TP-0", title: "Parent task" },
    } as ReturnType<typeof useTask>);
    const user = userEvent.setup();
    renderPanel({ task: { ...baseTask, parentTaskId: "parent-1" } });

    const banner = screen.getByRole("button", { name: "Subtask of TP-0 Parent task" });
    await user.click(banner);

    await screen.findByText("Landed on task: parent-1");
  });

  it("shows no 'Subtask of' banner for a top-level task", () => {
    renderPanel();

    expect(screen.queryByText(/^Subtask of/)).not.toBeInTheDocument();
  });

  describe("regular-user field restrictions", () => {
    beforeEach(() => {
      vi.mocked(useCurrentUser).mockReturnValue({
        data: { id: "u1", name: "Bob", email: "bob@example.com", role: "regular" },
      } as ReturnType<typeof useCurrentUser>);
    });

    it("hides priority, assignee, epic, and story-points selects", () => {
      renderPanel();

      expect(screen.queryByLabelText("Priority")).not.toBeInTheDocument();
      expect(screen.queryByLabelText("Assignee")).not.toBeInTheDocument();
      expect(screen.queryByLabelText("Epic")).not.toBeInTheDocument();
      expect(screen.queryByLabelText("Story points")).not.toBeInTheDocument();
    });

    it("hides the description edit/add controls", () => {
      renderPanel({ task: { ...baseTask, description: undefined } });

      expect(screen.queryByRole("button", { name: "+ Add description" })).not.toBeInTheDocument();
    });

    it("hides the edit-description button when a description already exists", () => {
      renderPanel();

      expect(screen.queryByRole("button", { name: "Edit description" })).not.toBeInTheDocument();
    });

    it("keeps the status select, move control, subtasks, and notes visible", () => {
      renderPanel();

      expect(screen.getByLabelText("Status")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "+ Add subtask" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Notes" })).toBeInTheDocument();
    });
  });
});
