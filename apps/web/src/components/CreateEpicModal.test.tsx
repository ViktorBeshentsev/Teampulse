import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCreateEpic } from "../hooks/useEpics";
import CreateEpicModal from "./CreateEpicModal";

vi.mock("../hooks/useEpics", () => ({
  useCreateEpic: vi.fn(),
}));

// MDXEditor renders a contentEditable toolbar-heavy DOM jsdom can't
// meaningfully drive — same substitution CreateTaskModal.test.tsx uses.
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

describe("CreateEpicModal", () => {
  const mutate = vi.fn();

  beforeEach(() => {
    mutate.mockReset();
    vi.mocked(useCreateEpic).mockReturnValue({ mutate, isPending: false } as ReturnType<typeof useCreateEpic>);
  });

  it("does not submit when the title is only whitespace", async () => {
    const user = userEvent.setup();
    render(<CreateEpicModal workspaceId="ws-1" onClose={() => {}} />);

    await user.type(screen.getByLabelText("Title"), "   ");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(mutate).not.toHaveBeenCalled();
  });

  it("submits trimmed title/description, closing on success", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<CreateEpicModal workspaceId="ws-1" onClose={onClose} />);

    await user.type(screen.getByLabelText("Title"), "  Redesign onboarding  ");
    await user.type(screen.getByLabelText("Add a description"), "  A big effort  ");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(mutate).toHaveBeenCalledWith(
      { title: "Redesign onboarding", description: "A big effort" },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );

    const [, options] = mutate.mock.calls[0];
    options.onSuccess();
    expect(onClose).toHaveBeenCalled();
  });

  it("has no assignee, priority, or story points fields", () => {
    render(<CreateEpicModal workspaceId="ws-1" onClose={() => {}} />);

    expect(screen.queryByLabelText("Assignee")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Priority")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Story points")).not.toBeInTheDocument();
  });

  it("calls onClose when Cancel is clicked", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<CreateEpicModal workspaceId="ws-1" onClose={onClose} />);

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onClose).toHaveBeenCalled();
  });

  it("shows a pending label and disables submit while creating", () => {
    vi.mocked(useCreateEpic).mockReturnValue({ mutate, isPending: true } as ReturnType<typeof useCreateEpic>);

    render(<CreateEpicModal workspaceId="ws-1" onClose={() => {}} />);

    expect(screen.getByRole("button", { name: "Creating…" })).toBeDisabled();
  });
});
