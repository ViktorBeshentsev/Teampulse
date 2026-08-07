import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import type { Sprint } from "@teampulse/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSprints } from "../../hooks/useSprints";
import SprintTree from "./SprintTree";

vi.mock("../../hooks/useSprints", () => ({
  useSprints: vi.fn(),
}));

function makeSprint(overrides: Partial<Sprint>): Sprint {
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

function BoardRouteMarker() {
  const { workspaceKey, boardName } = useParams<{ workspaceKey: string; boardName: string }>();
  return (
    <p>
      Landed on: {workspaceKey}/{boardName}
    </p>
  );
}

function renderTree() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={<SprintTree workspaceId="ws-1" workspaceKey="TP" />} />
        <Route path="/workspace/:workspaceKey/board/:boardName" element={<BoardRouteMarker />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("SprintTree", () => {
  beforeEach(() => {
    vi.mocked(useSprints).mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useSprints>);
  });

  it("groups sprints by quarter, showing the quarter headers for all groups", () => {
    vi.mocked(useSprints).mockReturnValue({
      data: [
        makeSprint({ id: "s1", quarterLabel: "2026Q1", code: "2026Q1S1", sprintIndex: 0, status: "completed" }),
        makeSprint({ id: "s2", quarterLabel: "2026Q3", code: "2026Q3S1", sprintIndex: 15, status: "planned" }),
      ],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useSprints>);

    renderTree();

    expect(screen.getByText("2026Q1")).toBeInTheDocument();
    expect(screen.getByText("2026Q3")).toBeInTheDocument();
  });

  it("default-expands the quarter containing today, leaving other quarters collapsed", () => {
    // currentQuarterLabel() is derived from the real clock, which this
    // environment's system date puts in 2026Q3.
    vi.mocked(useSprints).mockReturnValue({
      data: [
        makeSprint({ id: "s1", quarterLabel: "2026Q1", code: "2026Q1S1", sprintIndex: 0, status: "completed" }),
        makeSprint({ id: "s2", quarterLabel: "2026Q3", code: "2026Q3S1", sprintIndex: 15, status: "planned" }),
      ],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useSprints>);

    renderTree();

    expect(screen.getByRole("button", { name: "2026Q3S1" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "2026Q1S1" })).not.toBeInTheDocument();
  });

  it("navigates to the sprint's board when a sprint row is clicked", async () => {
    vi.mocked(useSprints).mockReturnValue({
      data: [makeSprint({ code: "2026Q1S1", quarterLabel: "2026Q1" })],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useSprints>);
    const user = userEvent.setup();
    renderTree();

    await user.click(screen.getByText("2026Q1")); // expand the quarter
    await user.click(screen.getByRole("button", { name: "2026Q1S1" }));

    await screen.findByText("Landed on: TP/2026Q1S1");
  });

  it("renders a completed sprint dimmed but still clickable, not disabled", async () => {
    vi.mocked(useSprints).mockReturnValue({
      data: [makeSprint({ code: "2026Q1S1", quarterLabel: "2026Q1", status: "completed" })],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useSprints>);
    const user = userEvent.setup();
    renderTree();

    await user.click(screen.getByText("2026Q1"));
    const sprintButton = screen.getByRole("button", { name: "2026Q1S1" });

    expect(sprintButton).not.toBeDisabled();
    await user.click(sprintButton);
    await screen.findByText("Landed on: TP/2026Q1S1");
  });

  it("marks the active sprint with a distinct visual marker", async () => {
    vi.mocked(useSprints).mockReturnValue({
      data: [makeSprint({ code: "2026Q1S1", quarterLabel: "2026Q1", status: "active" })],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useSprints>);
    const user = userEvent.setup();
    renderTree();

    await user.click(screen.getByText("2026Q1"));

    expect(screen.getByLabelText("Active sprint")).toBeInTheDocument();
  });

  it("shows a loading state", () => {
    vi.mocked(useSprints).mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
    } as ReturnType<typeof useSprints>);

    renderTree();

    expect(screen.getByText("Loading…")).toBeInTheDocument();
  });

  it("shows an error state", () => {
    vi.mocked(useSprints).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
    } as ReturnType<typeof useSprints>);

    renderTree();

    expect(screen.getByText("Failed to load sprints.")).toBeInTheDocument();
  });
});
