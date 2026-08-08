import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Board, Sprint } from "@teampulse/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCurrentUser } from "../hooks/useAuth";
import { useSprintByBoard, useSprints, useUpdateSprintStatus } from "../hooks/useSprints";
import SprintHeader from "./SprintHeader";

vi.mock("../hooks/useSprints", () => ({
  useSprintByBoard: vi.fn(),
  useSprints: vi.fn(),
  useUpdateSprintStatus: vi.fn(),
}));
vi.mock("../hooks/useAuth", () => ({
  useCurrentUser: vi.fn(),
}));

const BOARD: Board = {
  id: "board-1",
  workspaceId: "ws-1",
  name: "2026Q1S1",
  type: "sprint",
  position: 0,
  createdAt: "",
  updatedAt: "",
};

function makeSprint(overrides: Partial<Sprint> = {}): Sprint {
  return {
    id: "sprint-1",
    workspaceId: "ws-1",
    boardId: "board-1",
    sprintIndex: 0,
    quarterLabel: "2026Q1",
    sprintNumberInQuarter: 1,
    code: "2026Q1S1",
    startDate: "2026-01-05",
    endDate: "2026-01-18",
    status: "planned",
    createdAt: "",
    updatedAt: "",
    ...overrides,
  };
}

describe("SprintHeader", () => {
  const mutate = vi.fn();

  beforeEach(() => {
    mutate.mockReset();
    vi.mocked(useUpdateSprintStatus).mockReturnValue({
      mutate,
      isPending: false,
      isError: false,
    } as unknown as ReturnType<typeof useUpdateSprintStatus>);
    vi.mocked(useSprints).mockReturnValue({ data: [] } as ReturnType<typeof useSprints>);
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "u1", name: "Admin", email: "admin@example.com", role: "admin" },
    } as ReturnType<typeof useCurrentUser>);
  });

  it("renders nothing while the sprint hasn't loaded", () => {
    vi.mocked(useSprintByBoard).mockReturnValue({ data: undefined } as ReturnType<typeof useSprintByBoard>);

    const { container } = render(<SprintHeader board={BOARD} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("renders the sprint's code and formatted date range", () => {
    vi.mocked(useSprintByBoard).mockReturnValue({ data: makeSprint() } as ReturnType<typeof useSprintByBoard>);

    render(<SprintHeader board={BOARD} />);

    expect(screen.getByText("2026Q1S1")).toBeInTheDocument();
    expect(screen.getByText("Jan 5 – Jan 18")).toBeInTheDocument();
  });

  it("shows a Start Sprint button for a planned sprint and starts it on click", async () => {
    vi.mocked(useSprintByBoard).mockReturnValue({
      data: makeSprint({ status: "planned" }),
    } as ReturnType<typeof useSprintByBoard>);
    const user = userEvent.setup();
    render(<SprintHeader board={BOARD} />);

    await user.click(screen.getByRole("button", { name: "Start Sprint" }));

    expect(mutate).toHaveBeenCalledWith({ id: "sprint-1", input: { status: "active" } });
  });

  it("disables Start Sprint when another sprint in the workspace is already active", () => {
    vi.mocked(useSprintByBoard).mockReturnValue({
      data: makeSprint({ status: "planned" }),
    } as ReturnType<typeof useSprintByBoard>);
    vi.mocked(useSprints).mockReturnValue({
      data: [makeSprint({ id: "sprint-2", status: "active" })],
    } as ReturnType<typeof useSprints>);

    render(<SprintHeader board={BOARD} />);

    expect(screen.getByRole("button", { name: "Start Sprint" })).toBeDisabled();
  });

  it("shows a Finish Sprint button for an active sprint and finishes it on click", async () => {
    vi.mocked(useSprintByBoard).mockReturnValue({
      data: makeSprint({ status: "active" }),
    } as ReturnType<typeof useSprintByBoard>);
    const user = userEvent.setup();
    render(<SprintHeader board={BOARD} />);

    await user.click(screen.getByRole("button", { name: "Finish Sprint" }));

    expect(mutate).toHaveBeenCalledWith({ id: "sprint-1", input: { status: "completed" } });
  });

  it("shows a Completed pill and no action buttons for a completed sprint", () => {
    vi.mocked(useSprintByBoard).mockReturnValue({
      data: makeSprint({ status: "completed" }),
    } as ReturnType<typeof useSprintByBoard>);

    render(<SprintHeader board={BOARD} />);

    expect(screen.getByText("Completed")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Start Sprint" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Finish Sprint" })).not.toBeInTheDocument();
  });

  it("shows an error message when the status update fails", () => {
    vi.mocked(useSprintByBoard).mockReturnValue({
      data: makeSprint({ status: "planned" }),
    } as ReturnType<typeof useSprintByBoard>);
    vi.mocked(useUpdateSprintStatus).mockReturnValue({
      mutate,
      isPending: false,
      isError: true,
    } as unknown as ReturnType<typeof useUpdateSprintStatus>);

    render(<SprintHeader board={BOARD} />);

    expect(screen.getByText("Failed to update the sprint.")).toBeInTheDocument();
  });

  it("hides Start Sprint and Finish Sprint buttons for a regular user", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "u2", name: "Regular", email: "regular@example.com", role: "regular" },
    } as ReturnType<typeof useCurrentUser>);
    vi.mocked(useSprintByBoard).mockReturnValue({
      data: makeSprint({ status: "planned" }),
    } as ReturnType<typeof useSprintByBoard>);

    render(<SprintHeader board={BOARD} />);

    expect(screen.queryByRole("button", { name: "Start Sprint" })).not.toBeInTheDocument();
  });
});
