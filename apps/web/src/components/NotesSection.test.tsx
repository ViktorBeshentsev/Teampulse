import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Note } from "@teampulse/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCreateNote, useDeleteNote, useNotes, useUpdateNote } from "../hooks/useNotes";
import { useUsers } from "../hooks/useUsers";
import { useCurrentUser } from "../hooks/useAuth";
import NotesSection from "./NotesSection";

vi.mock("../hooks/useNotes", () => ({
  useNotes: vi.fn(),
  useCreateNote: vi.fn(),
  useUpdateNote: vi.fn(),
  useDeleteNote: vi.fn(),
}));

vi.mock("../hooks/useUsers", () => ({
  useUsers: vi.fn(),
}));

vi.mock("../hooks/useAuth", () => ({
  useCurrentUser: vi.fn(),
}));

// MDXEditor renders a contentEditable toolbar-heavy DOM that jsdom can't
// meaningfully drive; a plain textarea keeps these tests focused on
// NotesSection's own wiring instead of the editor's internals. The
// placeholder becomes the accessible name, distinguishing the composer's
// editor from a note's inline-edit editor when both are on screen at once.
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

const baseNote: Note = {
  id: "n1",
  taskId: "task-1",
  authorId: "u1",
  body: "**bold** note",
  createdAt: "",
  updatedAt: "",
};

describe("NotesSection", () => {
  const createMutate = vi.fn();
  const updateMutate = vi.fn();
  const deleteMutate = vi.fn();

  beforeEach(() => {
    createMutate.mockReset();
    updateMutate.mockReset();
    deleteMutate.mockReset();
    vi.mocked(useNotes).mockReturnValue({
      data: [baseNote],
      isLoading: false,
    } as ReturnType<typeof useNotes>);
    vi.mocked(useCreateNote).mockReturnValue({
      mutate: createMutate,
      isPending: false,
    } as ReturnType<typeof useCreateNote>);
    vi.mocked(useUpdateNote).mockReturnValue({
      mutate: updateMutate,
      isPending: false,
    } as ReturnType<typeof useUpdateNote>);
    vi.mocked(useDeleteNote).mockReturnValue({
      mutate: deleteMutate,
      isPending: false,
    } as ReturnType<typeof useDeleteNote>);
    vi.mocked(useUsers).mockReturnValue({
      data: [{ id: "u1", name: "Alice", email: "alice@example.com" }],
    } as ReturnType<typeof useUsers>);
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "u2", name: "Bob", email: "bob@example.com" },
    } as ReturnType<typeof useCurrentUser>);
  });

  it("renders a note's body as Markdown with the author's name", () => {
    render(<NotesSection taskId="task-1" />);

    expect(screen.getByText("Alice", { selector: "span" })).toBeInTheDocument();
    const bold = screen.getByText("bold");
    expect(bold.tagName).toBe("STRONG");
  });

  it("shows an empty state when there are no notes", () => {
    vi.mocked(useNotes).mockReturnValue({ data: [], isLoading: false } as ReturnType<typeof useNotes>);

    render(<NotesSection taskId="task-1" />);

    expect(screen.getByText("No notes yet.")).toBeInTheDocument();
  });

  it("shows the current logged-in user as the commenter, with no author picker", () => {
    render(<NotesSection taskId="task-1" />);

    expect(screen.getByText("Commenting as Bob")).toBeInTheDocument();
    expect(screen.queryByLabelText("Author")).not.toBeInTheDocument();
  });

  it("submits a new note with the trimmed body and no authorId", async () => {
    const user = userEvent.setup();
    render(<NotesSection taskId="task-1" />);

    await user.type(screen.getByLabelText("Add a note"), "  a new note  ");
    await user.click(screen.getByRole("button", { name: "Add note" }));

    expect(createMutate).toHaveBeenCalledWith(
      { taskId: "task-1", body: "a new note" },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it("does not submit an empty note", async () => {
    const user = userEvent.setup();
    render(<NotesSection taskId="task-1" />);

    await user.click(screen.getByRole("button", { name: "Add note" }));

    expect(createMutate).not.toHaveBeenCalled();
  });

  it("deletes a note on button click", async () => {
    const user = userEvent.setup();
    render(<NotesSection taskId="task-1" />);

    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(deleteMutate).toHaveBeenCalledWith("n1");
  });

  it("edits a note's body and saves it", async () => {
    const user = userEvent.setup();
    render(<NotesSection taskId="task-1" />);

    await user.click(screen.getByRole("button", { name: "Edit" }));
    const textarea = screen.getByLabelText("Edit your note");
    await user.clear(textarea);
    await user.type(textarea, "updated body");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(updateMutate).toHaveBeenCalledWith(
      { id: "n1", input: { body: "updated body" } },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });
});
