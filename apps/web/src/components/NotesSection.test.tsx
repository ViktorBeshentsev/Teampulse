import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Note } from "@teampulse/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCreateNote, useDeleteNote, useNotes, useUpdateNote } from "../hooks/useNotes";
import { useUsers } from "../hooks/useUsers";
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
  });

  it("renders a note's body as Markdown with the author's name", () => {
    render(<NotesSection taskId="task-1" onClose={() => {}} />);

    expect(screen.getByText("Alice", { selector: "span" })).toBeInTheDocument();
    const bold = screen.getByText("bold");
    expect(bold.tagName).toBe("STRONG");
  });

  it("shows an empty state when there are no notes", () => {
    vi.mocked(useNotes).mockReturnValue({ data: [], isLoading: false } as ReturnType<typeof useNotes>);

    render(<NotesSection taskId="task-1" onClose={() => {}} />);

    expect(screen.getByText("No notes yet.")).toBeInTheDocument();
  });

  it("submits a new note with the selected author and trimmed body", async () => {
    const user = userEvent.setup();
    render(<NotesSection taskId="task-1" onClose={() => {}} />);

    await user.selectOptions(screen.getByLabelText("Author"), "u1");
    await user.type(screen.getByLabelText("Note (Markdown)"), "  a new note  ");
    await user.click(screen.getByRole("button", { name: "Add note" }));

    expect(createMutate).toHaveBeenCalledWith(
      { taskId: "task-1", authorId: "u1", body: "a new note" },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it("does not submit without an author selected", async () => {
    const user = userEvent.setup();
    render(<NotesSection taskId="task-1" onClose={() => {}} />);

    await user.type(screen.getByLabelText("Note (Markdown)"), "a new note");
    await user.click(screen.getByRole("button", { name: "Add note" }));

    expect(createMutate).not.toHaveBeenCalled();
  });

  it("deletes a note on button click", async () => {
    const user = userEvent.setup();
    render(<NotesSection taskId="task-1" onClose={() => {}} />);

    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(deleteMutate).toHaveBeenCalledWith("n1");
  });

  it("edits a note's body and saves it", async () => {
    const user = userEvent.setup();
    render(<NotesSection taskId="task-1" onClose={() => {}} />);

    await user.click(screen.getByRole("button", { name: "Edit" }));
    const textarea = screen.getByDisplayValue("**bold** note");
    await user.clear(textarea);
    await user.type(textarea, "updated body");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(updateMutate).toHaveBeenCalledWith(
      { id: "n1", input: { body: "updated body" } },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });
});
