import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Task } from "@teampulse/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCreateNote, useDeleteNote, useNotes, useUpdateNote } from "../hooks/useNotes";
import { useUsers } from "../hooks/useUsers";
import { useCurrentUser } from "../hooks/useAuth";
import TaskDetailPanel from "./TaskDetailPanel";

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

const baseTask: Task = {
  id: "1",
  title: "Write docs",
  description: "Full task description",
  status: "in_progress",
  priority: "high",
  createdAt: "",
  updatedAt: "",
};

describe("TaskDetailPanel", () => {
  beforeEach(() => {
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
    vi.mocked(useUsers).mockReturnValue({ data: [] } as ReturnType<typeof useUsers>);
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "u1", name: "Bob", email: "bob@example.com" },
    } as ReturnType<typeof useCurrentUser>);
  });

  it("renders the task's title, status, priority, assignee, and description", () => {
    render(<TaskDetailPanel task={baseTask} assigneeName="Alice" onClose={() => {}} />);

    expect(screen.getByRole("heading", { name: "Write docs" })).toBeInTheDocument();
    expect(screen.getByText("in progress")).toBeInTheDocument();
    expect(screen.getByText("high")).toBeInTheDocument();
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("Full task description")).toBeInTheDocument();
  });

  it("shows Unassigned when there is no assignee name", () => {
    render(<TaskDetailPanel task={baseTask} onClose={() => {}} />);

    expect(screen.getByText("Unassigned")).toBeInTheDocument();
  });

  it("renders the embedded NotesSection", () => {
    render(<TaskDetailPanel task={baseTask} onClose={() => {}} />);

    expect(screen.getByRole("heading", { name: "Notes" })).toBeInTheDocument();
  });

  it("closes when the close button is clicked", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<TaskDetailPanel task={baseTask} onClose={onClose} />);

    await user.click(screen.getByRole("button", { name: "Close" }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
