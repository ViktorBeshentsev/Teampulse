import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MyTicket } from "@teampulse/shared";
import HomePage from "./HomePage";
import * as tasksApi from "../api/tasks";
import { useCurrentUser } from "../hooks/useAuth";

vi.mock("../api/tasks");
vi.mock("../hooks/useAuth", async () => {
  const actual = await vi.importActual<typeof import("../hooks/useAuth")>("../hooks/useAuth");
  return { ...actual, useCurrentUser: vi.fn() };
});

const WORKSPACE = { id: "ws-1", name: "Acme", key: "AC", createdAt: "", updatedAt: "" };

const BACKLOG_BOARD = {
  id: "board-backlog",
  workspaceId: "ws-1",
  name: "Backlog",
  type: "backlog" as const,
  position: 0,
  createdAt: "",
  updatedAt: "",
};

const SPRINT_BOARD = {
  id: "board-sprint",
  workspaceId: "ws-1",
  name: "2026Q1S1",
  type: "sprint" as const,
  position: 1,
  createdAt: "",
  updatedAt: "",
};

const SPRINT = {
  id: "sprint-1",
  workspaceId: "ws-1",
  boardId: "board-sprint",
  sprintIndex: 1,
  quarterLabel: "2026Q1",
  sprintNumberInQuarter: 1,
  code: "2026Q1S1",
  startDate: "2026-01-05",
  endDate: "2026-01-18",
  status: "active" as const,
  createdAt: "",
  updatedAt: "",
};

function backlogTicket(): MyTicket {
  return {
    task: {
      id: "task-1",
      title: "Fix the login bug",
      workspaceId: "ws-1",
      columnId: "col-backlog",
      key: "AC-1",
      priority: "high",
      createdAt: "",
      updatedAt: "",
    },
    board: BACKLOG_BOARD,
    workspace: WORKSPACE,
    sprint: null,
  };
}

function sprintTicket(): MyTicket {
  return {
    task: {
      id: "task-2",
      title: "Ship the new dashboard",
      workspaceId: "ws-1",
      columnId: "col-sprint",
      key: "AC-2",
      priority: "medium",
      createdAt: "",
      updatedAt: "",
    },
    board: SPRINT_BOARD,
    workspace: WORKSPACE,
    sprint: SPRINT,
  };
}

function TicketRouteMarker() {
  const { workspaceKey, boardName, ticketKey } = useParams<{
    workspaceKey: string;
    boardName: string;
    ticketKey: string;
  }>();
  return (
    <p>
      Landed on: {workspaceKey}/{boardName}/{ticketKey}
    </p>
  );
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route
            path="/workspace/:workspaceKey/board/:boardName/ticket/:ticketKey"
            element={<TicketRouteMarker />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("HomePage", () => {
  beforeEach(() => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "u1", name: "Ada Lovelace", email: "ada@example.com" },
    } as ReturnType<typeof useCurrentUser>);
  });

  it("shows a welcome heading with the current user's name", async () => {
    vi.mocked(tasksApi.getMyTickets).mockResolvedValue([]);

    renderPage();

    expect(await screen.findByRole("heading", { name: /Ada Lovelace/ })).toBeInTheDocument();
  });

  it("shows an empty state when the user has no assigned tickets", async () => {
    vi.mocked(tasksApi.getMyTickets).mockResolvedValue([]);

    renderPage();

    expect(await screen.findByText("You have no tickets assigned to you yet.")).toBeInTheDocument();
  });

  it("groups tickets by workspace, then by Backlog and Sprint", async () => {
    vi.mocked(tasksApi.getMyTickets).mockResolvedValue([backlogTicket(), sprintTicket()]);

    renderPage();

    expect(await screen.findByRole("heading", { name: "Acme" })).toBeInTheDocument();
    expect(screen.getByText("Backlog")).toBeInTheDocument();
    expect(screen.getByText("AC-1")).toBeInTheDocument();
    expect(screen.getByText("Fix the login bug")).toBeInTheDocument();
    expect(screen.getByText("2026Q1S1")).toBeInTheDocument();
    expect(screen.getByText("AC-2")).toBeInTheDocument();
    expect(screen.getByText("Ship the new dashboard")).toBeInTheDocument();
  });

  it("navigates to a ticket's own URL when its row is clicked", async () => {
    vi.mocked(tasksApi.getMyTickets).mockResolvedValue([backlogTicket()]);
    const user = userEvent.setup();

    renderPage();
    await screen.findByText("AC-1");
    await user.click(screen.getByText("Fix the login bug"));

    await screen.findByText("Landed on: AC/Backlog/AC-1");
  });
});
