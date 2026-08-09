import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCreateSubtask } from "../hooks/useTasks";
import { useWorkspaceMembers } from "../hooks/useWorkspaceMembers";
import CreateSubtaskModal from "./CreateSubtaskModal";

vi.mock("../hooks/useTasks", () => ({
  useCreateSubtask: vi.fn(),
}));

vi.mock("../hooks/useWorkspaceMembers", () => ({
  useWorkspaceMembers: vi.fn(),
}));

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

describe("CreateSubtaskModal", () => {
  const mutate = vi.fn();

  beforeEach(() => {
    mutate.mockReset();
    vi.mocked(useCreateSubtask).mockReturnValue({
      mutate,
      isPending: false,
    } as ReturnType<typeof useCreateSubtask>);
    vi.mocked(useWorkspaceMembers).mockReturnValue({
      data: [{ id: "u1", name: "Alice", email: "alice@example.com" }],
    } as ReturnType<typeof useWorkspaceMembers>);
  });

  it("does not submit when the title is only whitespace", async () => {
    const user = userEvent.setup();
    render(<CreateSubtaskModal parentTaskId="task-1" workspaceId="ws-1" onClose={() => {}} />);

    await user.type(screen.getByLabelText("Title"), "   ");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(mutate).not.toHaveBeenCalled();
  });

  it("has no column picker and creates the subtask under the given parent", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<CreateSubtaskModal parentTaskId="task-1" workspaceId="ws-1" onClose={onClose} />);

    expect(screen.queryByLabelText("Column")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Title"), "  Fix the flaky test  ");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(mutate).toHaveBeenCalledWith(
      {
        title: "Fix the flaky test",
        description: undefined,
        assigneeId: undefined,
        priority: "medium",
        storyPoints: 0,
      },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );

    const [, options] = mutate.mock.calls[0];
    options.onSuccess();
    expect(onClose).toHaveBeenCalled();
  });

  it("submits the selected assignee, priority, and story points", async () => {
    const user = userEvent.setup();
    render(<CreateSubtaskModal parentTaskId="task-1" workspaceId="ws-1" onClose={() => {}} />);

    await user.type(screen.getByLabelText("Title"), "Subtask");
    await user.selectOptions(screen.getByLabelText("Assignee"), "u1");
    await user.selectOptions(screen.getByLabelText("Priority"), "urgent");
    await user.selectOptions(screen.getByLabelText("Story points"), "3");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(mutate).toHaveBeenCalledWith(
      { title: "Subtask", description: undefined, assigneeId: "u1", priority: "urgent", storyPoints: 3 },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it("calls onClose when Cancel is clicked", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<CreateSubtaskModal parentTaskId="task-1" workspaceId="ws-1" onClose={onClose} />);

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onClose).toHaveBeenCalled();
  });

  it("shows a pending label and disables submit while creating", () => {
    vi.mocked(useCreateSubtask).mockReturnValue({
      mutate,
      isPending: true,
    } as ReturnType<typeof useCreateSubtask>);

    render(<CreateSubtaskModal parentTaskId="task-1" workspaceId="ws-1" onClose={() => {}} />);

    expect(screen.getByRole("button", { name: "Creating…" })).toBeDisabled();
  });
});
