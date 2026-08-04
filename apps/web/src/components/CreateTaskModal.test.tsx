import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCreateTask } from "../hooks/useTasks";
import { useUsers } from "../hooks/useUsers";
import CreateTaskModal from "./CreateTaskModal";

vi.mock("../hooks/useTasks", () => ({
  useCreateTask: vi.fn(),
}));

vi.mock("../hooks/useUsers", () => ({
  useUsers: vi.fn(),
}));

describe("CreateTaskModal", () => {
  const mutate = vi.fn();

  beforeEach(() => {
    mutate.mockReset();
    vi.mocked(useCreateTask).mockReturnValue({
      mutate,
      isPending: false,
    } as ReturnType<typeof useCreateTask>);
    vi.mocked(useUsers).mockReturnValue({
      data: [{ id: "u1", name: "Alice", email: "alice@example.com" }],
    } as ReturnType<typeof useUsers>);
  });

  it("does not submit when the title is only whitespace", async () => {
    const user = userEvent.setup();
    render(<CreateTaskModal onClose={() => {}} />);

    await user.type(screen.getByLabelText("Title"), "   ");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(mutate).not.toHaveBeenCalled();
  });

  it("submits the status selected from the dropdown", async () => {
    const user = userEvent.setup();
    render(<CreateTaskModal onClose={() => {}} />);

    await user.type(screen.getByLabelText("Title"), "New task");
    await user.selectOptions(screen.getByLabelText("Status"), "done");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(mutate).toHaveBeenCalledWith(
      { title: "New task", description: undefined, assigneeId: undefined, status: "done", priority: "medium" },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it("submits trimmed title/description and the selected assignee, closing on success", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<CreateTaskModal onClose={onClose} />);

    await user.type(screen.getByLabelText("Title"), "  New task  ");
    await user.type(screen.getByLabelText("Description"), "  details  ");
    await user.selectOptions(screen.getByLabelText("Assignee"), "u1");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(mutate).toHaveBeenCalledWith(
      { title: "New task", description: "details", assigneeId: "u1", status: "todo", priority: "medium" },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );

    const [, options] = mutate.mock.calls[0];
    options.onSuccess();
    expect(onClose).toHaveBeenCalled();
  });

  it("submits the priority selected from the dropdown", async () => {
    const user = userEvent.setup();
    render(<CreateTaskModal onClose={() => {}} />);

    await user.type(screen.getByLabelText("Title"), "New task");
    await user.selectOptions(screen.getByLabelText("Priority"), "urgent");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(mutate).toHaveBeenCalledWith(
      { title: "New task", description: undefined, assigneeId: undefined, status: "todo", priority: "urgent" },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it("calls onClose when Cancel is clicked", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<CreateTaskModal onClose={onClose} />);

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onClose).toHaveBeenCalled();
  });

  it("shows a pending label and disables submit while creating", () => {
    vi.mocked(useCreateTask).mockReturnValue({
      mutate,
      isPending: true,
    } as ReturnType<typeof useCreateTask>);

    render(<CreateTaskModal onClose={() => {}} />);

    expect(screen.getByRole("button", { name: "Creating…" })).toBeDisabled();
  });
});
