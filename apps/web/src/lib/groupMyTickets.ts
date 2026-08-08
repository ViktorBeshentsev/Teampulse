import type { MyTicket, Sprint, Workspace } from "@teampulse/shared";

export interface WorkspaceTicketGroup {
  workspace: Workspace;
  backlog: MyTicket[];
  sprints: { sprint: Sprint; tickets: MyTicket[] }[];
  // A pre-existing, general-purpose "kanban" board's tickets (e.g. a
  // leftover "Main" board from before that concept was removed) — rare,
  // grouped by board name so they still show up somewhere rather than
  // silently vanishing from a user's own ticket list.
  other: { boardName: string; tickets: MyTicket[] }[];
}

// Groups a flat MyTicket[] by workspace, then splits each workspace's
// tickets into a Backlog bucket, one bucket per Sprint (sorted chronologically
// by sprintIndex), and an "other" bucket per any leftover non-sprint,
// non-backlog board — same "extract the pure grouping logic so it's testable
// without rendering" approach as sprintGrouping.ts's groupByQuarter.
export function groupMyTickets(tickets: MyTicket[]): WorkspaceTicketGroup[] {
  const groupsByWorkspaceId = new Map<string, WorkspaceTicketGroup>();

  for (const ticket of tickets) {
    let group = groupsByWorkspaceId.get(ticket.workspace.id);
    if (!group) {
      group = { workspace: ticket.workspace, backlog: [], sprints: [], other: [] };
      groupsByWorkspaceId.set(ticket.workspace.id, group);
    }

    if (ticket.board.type === "backlog") {
      group.backlog.push(ticket);
    } else if (ticket.board.type === "sprint" && ticket.sprint) {
      const existingSprint = group.sprints.find((s) => s.sprint.id === ticket.sprint!.id);
      if (existingSprint) {
        existingSprint.tickets.push(ticket);
      } else {
        group.sprints.push({ sprint: ticket.sprint, tickets: [ticket] });
      }
    } else {
      const existingOther = group.other.find((o) => o.boardName === ticket.board.name);
      if (existingOther) {
        existingOther.tickets.push(ticket);
      } else {
        group.other.push({ boardName: ticket.board.name, tickets: [ticket] });
      }
    }
  }

  const groups = [...groupsByWorkspaceId.values()];
  for (const group of groups) {
    group.sprints.sort((a, b) => a.sprint.sprintIndex - b.sprint.sprintIndex);
  }
  groups.sort((a, b) => a.workspace.name.localeCompare(b.workspace.name));
  return groups;
}
