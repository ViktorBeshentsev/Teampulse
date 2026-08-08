import { useNavigate } from "react-router-dom";
import type { MyTicket } from "@teampulse/shared";
import { useCurrentUser } from "../hooks/useAuth";
import { useMyTickets } from "../hooks/useTasks";
import { groupMyTickets } from "../lib/groupMyTickets";
import { PRIORITY_BADGE_CLASSES } from "../priorityColors";

function ticketUrl(ticket: MyTicket): string {
  return `/workspace/${encodeURIComponent(ticket.workspace.key)}/board/${encodeURIComponent(ticket.board.name)}/ticket/${encodeURIComponent(ticket.task.key)}`;
}

interface TicketListProps {
  tickets: MyTicket[];
}

// Same clickable-row shape as BacklogList's rows (key + title + priority
// badge, role="button" with Enter/Space activation) so a ticket looks and
// behaves the same whether reached from here or from its own board.
function TicketList({ tickets }: TicketListProps) {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
      {tickets.map((ticket) => (
        <div
          key={ticket.task.id}
          role="button"
          tabIndex={0}
          onClick={() => navigate(ticketUrl(ticket))}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              navigate(ticketUrl(ticket));
            }
          }}
          className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-slate-50"
        >
          <span className="whitespace-nowrap text-xs font-semibold text-slate-400">{ticket.task.key}</span>
          <span className="flex-1 truncate text-sm font-medium text-ink">{ticket.task.title}</span>
          <span
            className={`whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium capitalize ${PRIORITY_BADGE_CLASSES[ticket.task.priority]}`}
          >
            {ticket.task.priority}
          </span>
        </div>
      ))}
    </div>
  );
}

// The permanent landing page — both right after login and any time `/` is
// visited (see App.tsx; replaces the old BoardRedirect "jump into the
// last/first board" behavior entirely). A welcome heading, then every
// ticket assigned to the current user, grouped by workspace and then by
// Sprint/Backlog within each workspace.
function HomePage() {
  const { data: user } = useCurrentUser();
  const ticketsQuery = useMyTickets();
  const groups = groupMyTickets(ticketsQuery.data ?? []);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Welcome{user ? `, ${user.name}` : ""}</h1>
        <p className="text-sm text-slate-500">Here are your tickets across every workspace.</p>
      </div>

      {ticketsQuery.isLoading && <p className="text-sm text-slate-500">Loading your tickets…</p>}
      {ticketsQuery.isError && <p className="text-sm text-danger">Failed to load your tickets.</p>}

      {ticketsQuery.data && groups.length === 0 && (
        <p className="text-sm text-slate-500">You have no tickets assigned to you yet.</p>
      )}

      <div className="flex flex-col gap-6">
        {groups.map((group) => (
          <div key={group.workspace.id}>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{group.workspace.key}</p>
            <h2 className="mb-3 text-lg font-semibold text-ink">{group.workspace.name}</h2>

            <div className="flex flex-col gap-3">
              {group.backlog.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-semibold text-slate-500">Backlog</p>
                  <TicketList tickets={group.backlog} />
                </div>
              )}
              {group.sprints.map(({ sprint, tickets }) => (
                <div key={sprint.id}>
                  <p
                    className={`mb-1.5 text-xs font-semibold ${
                      sprint.status === "completed" ? "text-slate-400" : "text-slate-500"
                    }`}
                  >
                    {sprint.code}
                    {sprint.status === "active" && (
                      <span className="ml-1.5 rounded-full bg-primary/10 px-1.5 py-0.5 text-primary">Active</span>
                    )}
                  </p>
                  <TicketList tickets={tickets} />
                </div>
              ))}
              {group.other.map(({ boardName, tickets }) => (
                <div key={boardName}>
                  <p className="mb-1.5 text-xs font-semibold text-slate-500">{boardName}</p>
                  <TicketList tickets={tickets} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default HomePage;
