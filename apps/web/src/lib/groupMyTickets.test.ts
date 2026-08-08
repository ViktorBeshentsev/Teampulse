import { describe, expect, it } from "vitest";
import type { Board, MyTicket, Sprint, Task, Workspace } from "@teampulse/shared";
import { groupMyTickets } from "./groupMyTickets";

const WORKSPACE_A: Workspace = { id: "ws-a", name: "Acme", key: "AC", createdAt: "", updatedAt: "" };
const WORKSPACE_B: Workspace = { id: "ws-b", name: "Beta", key: "BE", createdAt: "", updatedAt: "" };

const BACKLOG_BOARD: Board = {
  id: "board-backlog",
  workspaceId: "ws-a",
  name: "Backlog",
  type: "backlog",
  position: 0,
  createdAt: "",
  updatedAt: "",
};

const SPRINT_1_BOARD: Board = {
  id: "board-sprint-1",
  workspaceId: "ws-a",
  name: "2026Q1S1",
  type: "sprint",
  position: 1,
  createdAt: "",
  updatedAt: "",
};

const SPRINT_2_BOARD: Board = {
  id: "board-sprint-2",
  workspaceId: "ws-a",
  name: "2026Q1S2",
  type: "sprint",
  position: 2,
  createdAt: "",
  updatedAt: "",
};

const MAIN_BOARD: Board = {
  id: "board-main",
  workspaceId: "ws-a",
  name: "Main",
  type: "kanban",
  position: 3,
  createdAt: "",
  updatedAt: "",
};

const SPRINT_1: Sprint = {
  id: "sprint-1",
  workspaceId: "ws-a",
  boardId: "board-sprint-1",
  sprintIndex: 1,
  quarterLabel: "2026Q1",
  sprintNumberInQuarter: 1,
  code: "2026Q1S1",
  startDate: "2026-01-05",
  endDate: "2026-01-18",
  status: "completed",
  createdAt: "",
  updatedAt: "",
};

const SPRINT_2: Sprint = {
  ...SPRINT_1,
  id: "sprint-2",
  boardId: "board-sprint-2",
  sprintIndex: 2,
  code: "2026Q1S2",
  status: "active",
};

function task(id: string, title: string): Task {
  return { id, title, workspaceId: "ws-a", key: `AC-${id}`, priority: "medium", createdAt: "", updatedAt: "" };
}

function ticket(overrides: Partial<MyTicket> & Pick<MyTicket, "task" | "board">): MyTicket {
  return { workspace: WORKSPACE_A, sprint: null, ...overrides };
}

describe("groupMyTickets", () => {
  it("groups tickets by workspace", () => {
    const inA = ticket({ task: task("1", "In Acme"), board: BACKLOG_BOARD, workspace: WORKSPACE_A });
    const inB = ticket({ task: task("2", "In Beta"), board: BACKLOG_BOARD, workspace: WORKSPACE_B });

    const groups = groupMyTickets([inA, inB]);

    expect(groups).toHaveLength(2);
    expect(groups.map((g) => g.workspace.name)).toEqual(["Acme", "Beta"]);
  });

  it("sorts workspace groups alphabetically by name", () => {
    const inB = ticket({ task: task("1", "In Beta"), board: BACKLOG_BOARD, workspace: WORKSPACE_B });
    const inA = ticket({ task: task("2", "In Acme"), board: BACKLOG_BOARD, workspace: WORKSPACE_A });

    const groups = groupMyTickets([inB, inA]);

    expect(groups.map((g) => g.workspace.name)).toEqual(["Acme", "Beta"]);
  });

  it("puts a backlog-board ticket in the backlog bucket", () => {
    const t = ticket({ task: task("1", "Backlog ticket"), board: BACKLOG_BOARD });

    const [group] = groupMyTickets([t]);

    expect(group.backlog).toEqual([t]);
    expect(group.sprints).toEqual([]);
    expect(group.other).toEqual([]);
  });

  it("groups sprint-board tickets by sprint, sorted chronologically by sprintIndex", () => {
    const sprint2Ticket = ticket({ task: task("1", "In sprint 2"), board: SPRINT_2_BOARD, sprint: SPRINT_2 });
    const sprint1TicketA = ticket({ task: task("2", "In sprint 1, a"), board: SPRINT_1_BOARD, sprint: SPRINT_1 });
    const sprint1TicketB = ticket({ task: task("3", "In sprint 1, b"), board: SPRINT_1_BOARD, sprint: SPRINT_1 });

    const [group] = groupMyTickets([sprint2Ticket, sprint1TicketA, sprint1TicketB]);

    expect(group.sprints.map((s) => s.sprint.code)).toEqual(["2026Q1S1", "2026Q1S2"]);
    expect(group.sprints[0].tickets).toEqual([sprint1TicketA, sprint1TicketB]);
    expect(group.sprints[1].tickets).toEqual([sprint2Ticket]);
  });

  it("groups a leftover kanban board's tickets into the other bucket, by board name", () => {
    const t = ticket({ task: task("1", "On Main"), board: MAIN_BOARD });

    const [group] = groupMyTickets([t]);

    expect(group.other).toEqual([{ boardName: "Main", tickets: [t] }]);
    expect(group.backlog).toEqual([]);
    expect(group.sprints).toEqual([]);
  });

  it("returns an empty array for no tickets", () => {
    expect(groupMyTickets([])).toEqual([]);
  });
});
