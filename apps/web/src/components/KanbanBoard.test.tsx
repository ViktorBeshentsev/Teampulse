import { render, screen } from "@testing-library/react";
import type { DragEndEvent } from "@dnd-kit/core";
import type { BoardColumn, Task } from "@teampulse/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCurrentUser } from "../hooks/useAuth";
import { useTask, useUpdateTask } from "../hooks/useTasks";
import { useUsers } from "../hooks/useUsers";
import { useCreateGithubIssue, usePrStatus } from "../hooks/useGithubIntegration";
import KanbanBoard, { applyColumnOverrides, resolveDropColumn } from "./KanbanBoard";

vi.mock("../hooks/useTasks", () => ({
  useUpdateTask: vi.fn(),
  useTask: vi.fn(),
}));

vi.mock("../hooks/useUsers", () => ({
  useUsers: vi.fn(),
}));

vi.mock("../hooks/useGithubIntegration", () => ({
  useCreateGithubIssue: vi.fn(),
  usePrStatus: vi.fn(),
}));

vi.mock("../hooks/useAuth", () => ({
  useCurrentUser: vi.fn(),
}));

const columns: BoardColumn[] = [
  { id: "todo", boardId: "board-1", label: "Todo", position: 0, createdAt: "" },
  { id: "in-progress", boardId: "board-1", label: "In Progress", position: 1, createdAt: "" },
  { id: "review", boardId: "board-1", label: "Review", position: 2, createdAt: "" },
  { id: "done", boardId: "board-1", label: "Done", position: 3, createdAt: "" },
];

function makeTask(overrides: Partial<Task>): Task {
  return {
    id: "1",
    title: "Write docs",
    workspaceId: "ws-1",
    columnId: "todo",
    key: "TP-1",
    priority: "medium",
    createdAt: "",
    updatedAt: "",
    ...overrides,
  };
}

describe("KanbanBoard", () => {
  beforeEach(() => {
    vi.mocked(useUpdateTask).mockReturnValue({ mutate: vi.fn() } as ReturnType<typeof useUpdateTask>);
    vi.mocked(useTask).mockReturnValue({ data: undefined } as ReturnType<typeof useTask>);
    vi.mocked(useUsers).mockReturnValue({ data: [] } as ReturnType<typeof useUsers>);
    vi.mocked(useCreateGithubIssue).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as ReturnType<typeof useCreateGithubIssue>);
    vi.mocked(usePrStatus).mockReturnValue({ data: undefined } as ReturnType<typeof usePrStatus>);
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "u1", name: "Admin", email: "admin@example.com", role: "admin" },
    } as ReturnType<typeof useCurrentUser>);
  });

  it("always renders one column per board column, even with no tasks", () => {
    render(<KanbanBoard tasks={[]} columns={columns} onOpenTask={() => {}} />);

    expect(screen.getByText("Todo")).toBeInTheDocument();
    expect(screen.getByText("In Progress")).toBeInTheDocument();
    expect(screen.getByText("Review")).toBeInTheDocument();
    expect(screen.getByText("Done")).toBeInTheDocument();
  });

  it("places each task into the column matching its columnId", () => {
    render(
      <KanbanBoard
        tasks={[
          makeTask({ id: "1", title: "Todo task", columnId: "todo" }),
          makeTask({ id: "2", title: "Done task", columnId: "done" }),
        ]}
        columns={columns}
        onOpenTask={() => {}}
      />,
    );

    expect(screen.getByText("Todo task")).toBeInTheDocument();
    expect(screen.getByText("Done task")).toBeInTheDocument();
  });
});

function makeDragEndEvent(overId: string | null, activeColumnId?: string): DragEndEvent {
  return {
    active: {
      id: "1",
      data: { current: activeColumnId ? { columnId: activeColumnId } : undefined },
      rect: { current: { initial: null, translated: null } },
    },
    over: overId
      ? {
          id: overId,
          rect: {} as never,
          disabled: false,
          data: { current: undefined },
        }
      : null,
    collisions: null,
    delta: { x: 0, y: 0 },
    activatorEvent: new Event("pointerdown"),
  } as unknown as DragEndEvent;
}

const columnIds = columns.map((column) => column.id);

describe("resolveDropColumn", () => {
  it("returns the taskId and new columnId for a valid cross-column drop", () => {
    const event = makeDragEndEvent("done", "todo");

    expect(resolveDropColumn(event, columnIds)).toEqual({ taskId: "1", columnId: "done" });
  });

  it("returns null for a same-column drop (no-op)", () => {
    const event = makeDragEndEvent("todo", "todo");

    expect(resolveDropColumn(event, columnIds)).toBeNull();
  });

  it("returns null when dropped outside any target", () => {
    const event = makeDragEndEvent(null, "todo");

    expect(resolveDropColumn(event, columnIds)).toBeNull();
  });

  it("returns null when the drop target id isn't a valid column", () => {
    const event = makeDragEndEvent("nonsense", "todo");

    expect(resolveDropColumn(event, columnIds)).toBeNull();
  });
});

describe("applyColumnOverrides", () => {
  it("returns tasks unchanged when there are no overrides", () => {
    const tasks = [makeTask({ id: "1", columnId: "todo" }), makeTask({ id: "2", columnId: "done" })];

    expect(applyColumnOverrides(tasks, {})).toEqual(tasks);
  });

  it("overrides only the columnId of matching task ids", () => {
    const tasks = [makeTask({ id: "1", columnId: "todo" }), makeTask({ id: "2", columnId: "done" })];

    const result = applyColumnOverrides(tasks, { "1": "in-progress" });

    expect(result.find((task) => task.id === "1")?.columnId).toBe("in-progress");
    expect(result.find((task) => task.id === "2")?.columnId).toBe("done");
  });

  it("leaves tasks with no matching override untouched", () => {
    const tasks = [makeTask({ id: "1", columnId: "todo" })];

    const result = applyColumnOverrides(tasks, { nonexistent: "done" });

    expect(result).toEqual(tasks);
  });
});
