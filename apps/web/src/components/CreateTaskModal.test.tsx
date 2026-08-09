import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { BoardColumn } from "@teampulse/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCreateTask } from "../hooks/useTasks";
import { useWorkspaceMembers } from "../hooks/useWorkspaceMembers";
import CreateTaskModal from "./CreateTaskModal";

vi.mock("../hooks/useTasks", () => ({
  useCreateTask: vi.fn(),
}));

vi.mock("../hooks/useWorkspaceMembers", () => ({
  useWorkspaceMembers: vi.fn(),
}));

// MDXEditor renders a contentEditable toolbar-heavy DOM that jsdom can't
// meaningfully drive; a plain textarea keeps these tests focused on
// CreateTaskModal's own wiring instead of the editor's internals.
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
      aria-label="Description"
      placeholder={placeholder}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

const columns: BoardColumn[] = [
  { id: "col-todo", boardId: "board-1", label: "Todo", position: 0, createdAt: "" },
  { id: "col-done", boardId: "board-1", label: "Done", position: 1, createdAt: "" },
];

const backlogColumns: BoardColumn[] = [
  { id: "col-backlog", boardId: "board-2", label: "Backlog", position: 0, createdAt: "" },
];

describe("CreateTaskModal", () => {
  const mutate = vi.fn();

  beforeEach(() => {
    mutate.mockReset();
    vi.mocked(useCreateTask).mockReturnValue({
      mutate,
      isPending: false,
    } as ReturnType<typeof useCreateTask>);
    vi.mocked(useWorkspaceMembers).mockReturnValue({
      data: [{ id: "u1", name: "Alice", email: "alice@example.com" }],
    } as ReturnType<typeof useWorkspaceMembers>);
  });

  it("does not submit when the title is only whitespace", async () => {
    const user = userEvent.setup();
    render(<CreateTaskModal columns={columns} workspaceId="ws-1" onClose={() => {}} />);

    await user.type(screen.getByLabelText("Title"), "   ");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(mutate).not.toHaveBeenCalled();
  });

  it("has no column picker and always submits the board's first column", async () => {
    const user = userEvent.setup();
    render(<CreateTaskModal columns={columns} workspaceId="ws-1" onClose={() => {}} />);

    expect(screen.queryByLabelText("Column")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Title"), "New task");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(mutate).toHaveBeenCalledWith(
      { title: "New task", description: undefined, assigneeId: undefined, columnId: "col-todo", priority: "medium", storyPoints: 0 },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it("submits trimmed title/description and the selected assignee, closing on success", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<CreateTaskModal columns={columns} workspaceId="ws-1" onClose={onClose} />);

    await user.type(screen.getByLabelText("Title"), "  New task  ");
    await user.type(screen.getByLabelText("Description"), "  details  ");
    await user.selectOptions(screen.getByLabelText("Assignee"), "u1");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(mutate).toHaveBeenCalledWith(
      { title: "New task", description: "details", assigneeId: "u1", columnId: "col-todo", priority: "medium", storyPoints: 0 },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );

    const [, options] = mutate.mock.calls[0];
    options.onSuccess();
    expect(onClose).toHaveBeenCalled();
  });

  it("submits the priority selected from the dropdown", async () => {
    const user = userEvent.setup();
    render(<CreateTaskModal columns={columns} workspaceId="ws-1" onClose={() => {}} />);

    await user.type(screen.getByLabelText("Title"), "New task");
    await user.selectOptions(screen.getByLabelText("Priority"), "urgent");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(mutate).toHaveBeenCalledWith(
      { title: "New task", description: undefined, assigneeId: undefined, columnId: "col-todo", priority: "urgent", storyPoints: 0 },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it("submits the story points selected from the dropdown", async () => {
    const user = userEvent.setup();
    render(<CreateTaskModal columns={columns} workspaceId="ws-1" onClose={() => {}} />);

    await user.type(screen.getByLabelText("Title"), "New task");
    await user.selectOptions(screen.getByLabelText("Story points"), "8");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(mutate).toHaveBeenCalledWith(
      { title: "New task", description: undefined, assigneeId: undefined, columnId: "col-todo", priority: "medium", storyPoints: 8 },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it("calls onClose when Cancel is clicked", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<CreateTaskModal columns={columns} workspaceId="ws-1" onClose={onClose} />);

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onClose).toHaveBeenCalled();
  });

  it("shows a pending label and disables submit while creating", () => {
    vi.mocked(useCreateTask).mockReturnValue({
      mutate,
      isPending: true,
    } as ReturnType<typeof useCreateTask>);

    render(<CreateTaskModal columns={columns} workspaceId="ws-1" onClose={() => {}} />);

    expect(screen.getByRole("button", { name: "Creating…" })).toBeDisabled();
  });

  it("silently uses a backlog board's sole implicit column", async () => {
    const user = userEvent.setup();
    render(<CreateTaskModal columns={backlogColumns} workspaceId="ws-1" onClose={() => {}} />);

    await user.type(screen.getByLabelText("Title"), "New task");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(mutate).toHaveBeenCalledWith(
      { title: "New task", description: undefined, assigneeId: undefined, columnId: "col-backlog", priority: "medium", storyPoints: 0 },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });
});
