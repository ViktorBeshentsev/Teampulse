import { render, screen } from "@testing-library/react";
import type { DragEndEvent } from "@dnd-kit/core";
import type { Task } from "@teampulse/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useUpdateTask } from "../hooks/useTasks";
import { useUsers } from "../hooks/useUsers";
import { useCreateGithubIssue, usePrStatus } from "../hooks/useGithubIntegration";
import KanbanBoard, { resolveDropStatus } from "./KanbanBoard";

vi.mock("../hooks/useTasks", () => ({
  useUpdateTask: vi.fn(),
}));

vi.mock("../hooks/useUsers", () => ({
  useUsers: vi.fn(),
}));

vi.mock("../hooks/useGithubIntegration", () => ({
  useCreateGithubIssue: vi.fn(),
  usePrStatus: vi.fn(),
}));

function makeTask(overrides: Partial<Task>): Task {
  return {
    id: "1",
    title: "Write docs",
    status: "todo",
    priority: "medium",
    createdAt: "",
    updatedAt: "",
    ...overrides,
  };
}

describe("KanbanBoard", () => {
  beforeEach(() => {
    vi.mocked(useUpdateTask).mockReturnValue({ mutate: vi.fn() } as ReturnType<typeof useUpdateTask>);
    vi.mocked(useUsers).mockReturnValue({ data: [] } as ReturnType<typeof useUsers>);
    vi.mocked(useCreateGithubIssue).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as ReturnType<typeof useCreateGithubIssue>);
    vi.mocked(usePrStatus).mockReturnValue({ data: undefined } as ReturnType<typeof usePrStatus>);
  });

  it("always renders one column per status, even with no tasks", () => {
    render(<KanbanBoard tasks={[]} onOpenTask={() => {}} />);

    expect(screen.getByText("todo")).toBeInTheDocument();
    expect(screen.getByText("in progress")).toBeInTheDocument();
    expect(screen.getByText("review")).toBeInTheDocument();
    expect(screen.getByText("done")).toBeInTheDocument();
  });

  it("places each task into the column matching its status", () => {
    render(
      <KanbanBoard
        tasks={[
          makeTask({ id: "1", title: "Todo task", status: "todo" }),
          makeTask({ id: "2", title: "Done task", status: "done" }),
        ]}
        onOpenTask={() => {}}
      />,
    );

    expect(screen.getByText("Todo task")).toBeInTheDocument();
    expect(screen.getByText("Done task")).toBeInTheDocument();
  });
});

function makeDragEndEvent(overId: string | null, activeStatus?: string): DragEndEvent {
  return {
    active: {
      id: "1",
      data: { current: activeStatus ? { status: activeStatus } : undefined },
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

describe("resolveDropStatus", () => {
  it("returns the taskId and new status for a valid cross-column drop", () => {
    const event = makeDragEndEvent("done", "todo");

    expect(resolveDropStatus(event)).toEqual({ taskId: "1", status: "done" });
  });

  it("returns null for a same-column drop (no-op)", () => {
    const event = makeDragEndEvent("todo", "todo");

    expect(resolveDropStatus(event)).toBeNull();
  });

  it("returns null when dropped outside any target", () => {
    const event = makeDragEndEvent(null, "todo");

    expect(resolveDropStatus(event)).toBeNull();
  });

  it("returns null when the drop target id isn't a valid TaskStatus", () => {
    const event = makeDragEndEvent("nonsense", "todo");

    expect(resolveDropStatus(event)).toBeNull();
  });
});
