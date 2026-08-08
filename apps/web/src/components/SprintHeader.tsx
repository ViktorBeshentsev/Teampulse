import type { Board } from "@teampulse/shared";
import { useCurrentUser } from "../hooks/useAuth";
import { useSprintByBoard, useSprints, useUpdateSprintStatus } from "../hooks/useSprints";
import { canManage } from "../lib/roles";

interface SprintHeaderProps {
  board: Board;
}

function formatDate(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00.000Z`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

// Renders in the board-type heading slot BoardPage reserves above the filter
// row, for a sprint-type board — no tabs (a sprint board is reached via the
// sidebar's Sprints tree, not any board switcher) and no delete option (the
// API already rejects that); just the sprint's code/date range and
// Start/Finish lifecycle buttons.
function SprintHeader({ board }: SprintHeaderProps) {
  const { data: currentUser } = useCurrentUser();
  const sprintQuery = useSprintByBoard(board.id);
  const sprint = sprintQuery.data;
  const workspaceSprintsQuery = useSprints(sprint?.workspaceId);
  const updateStatus = useUpdateSprintStatus();

  if (!sprint) {
    return null;
  }

  const anotherSprintIsActive = workspaceSprintsQuery.data?.some(
    (s) => s.id !== sprint.id && s.status === "active",
  );

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
      <span className="text-sm font-semibold text-ink">{sprint.code}</span>
      <span className="text-xs text-slate-500">
        {formatDate(sprint.startDate)} – {formatDate(sprint.endDate)}
      </span>
      {sprint.status === "completed" && (
        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">Completed</span>
      )}
      {sprint.status === "planned" && canManage(currentUser) && (
        <button
          type="button"
          className="ml-auto rounded bg-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-60"
          onClick={() => updateStatus.mutate({ id: sprint.id, input: { status: "active" } })}
          disabled={updateStatus.isPending || anotherSprintIsActive}
          title={anotherSprintIsActive ? "Finish the workspace's currently active sprint first" : undefined}
        >
          Start Sprint
        </button>
      )}
      {sprint.status === "active" && canManage(currentUser) && (
        <button
          type="button"
          className="ml-auto rounded bg-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-60"
          onClick={() => updateStatus.mutate({ id: sprint.id, input: { status: "completed" } })}
          disabled={updateStatus.isPending}
        >
          Finish Sprint
        </button>
      )}
      {updateStatus.isError && <p className="text-xs text-danger">Failed to update the sprint.</p>}
    </div>
  );
}

export default SprintHeader;
