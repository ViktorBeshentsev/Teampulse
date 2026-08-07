import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { Sprint } from "@teampulse/shared";
import { useSprints } from "../../hooks/useSprints";

interface SprintTreeProps {
  workspaceId: string;
  workspaceKey: string;
}

function groupByQuarter(sprints: Sprint[]): Map<string, Sprint[]> {
  const groups = new Map<string, Sprint[]>();
  for (const sprint of sprints) {
    const existing = groups.get(sprint.quarterLabel);
    if (existing) {
      existing.push(sprint);
    } else {
      groups.set(sprint.quarterLabel, [sprint]);
    }
  }
  return groups;
}

// "{year}Q{quarter}" strings sort correctly both lexicographically and
// chronologically (4-digit year + single digit 1-4) — no date parsing needed.
function currentQuarterLabel(): string {
  const now = new Date();
  const quarter = Math.floor(now.getUTCMonth() / 3) + 1;
  return `${now.getUTCFullYear()}Q${quarter}`;
}

// Fetches a workspace's sprints (GET /workspaces/:id/sprints, which
// ensures freshness server-side before returning), groups them by
// quarterLabel client-side, and renders as an expand/collapse tree —
// quarters and sprints-within-a-quarter both sorted descending (current
// first), with the quarter containing today default-expanded. Completed
// sprints render dimmed but stay a normal clickable button (viewable, not
// locked); the active one gets a small dot marker since descending order
// alone doesn't guarantee it's first (already-generated future-quarter
// sprints can sit above it).
function SprintTree({ workspaceId, workspaceKey }: SprintTreeProps) {
  const navigate = useNavigate();
  const sprintsQuery = useSprints(workspaceId);
  const [expandedQuarters, setExpandedQuarters] = useState<Set<string>>(() => new Set([currentQuarterLabel()]));

  const toggleQuarter = (quarterLabel: string) => {
    setExpandedQuarters((prev) => {
      const next = new Set(prev);
      if (next.has(quarterLabel)) {
        next.delete(quarterLabel);
      } else {
        next.add(quarterLabel);
      }
      return next;
    });
  };

  if (sprintsQuery.isLoading) {
    return <p className="px-2 py-1 text-xs text-white/40">Loading…</p>;
  }

  if (sprintsQuery.isError) {
    return <p className="px-2 py-1 text-xs text-danger-light">Failed to load sprints.</p>;
  }

  const groups = groupByQuarter(sprintsQuery.data ?? []);
  const quarterLabels = [...groups.keys()].sort().reverse();

  return (
    <div className="ml-5 flex flex-col gap-0.5 border-l border-white/10 pl-2">
      {quarterLabels.map((quarterLabel) => {
        const sprints = [...(groups.get(quarterLabel) ?? [])].sort((a, b) => b.sprintIndex - a.sprintIndex);
        const isExpanded = expandedQuarters.has(quarterLabel);
        return (
          <div key={quarterLabel} className="flex flex-col gap-0.5">
            <button
              type="button"
              aria-expanded={isExpanded}
              onClick={() => toggleQuarter(quarterLabel)}
              className="flex items-center gap-1 rounded px-2 py-1 text-left text-xs font-medium text-white/50 hover:bg-white/5 hover:text-white"
            >
              {isExpanded ? (
                <ChevronDown className="h-3 w-3 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
              )}
              {quarterLabel}
            </button>
            {isExpanded && (
              <div className="ml-3 flex flex-col gap-0.5 border-l border-white/10 pl-2">
                {sprints.map((sprint) => (
                  <button
                    key={sprint.id}
                    type="button"
                    onClick={() =>
                      navigate(
                        `/workspace/${encodeURIComponent(workspaceKey)}/board/${encodeURIComponent(sprint.code)}`,
                      )
                    }
                    className={`flex items-center gap-1.5 rounded px-2 py-1 text-left text-xs hover:bg-white/5 hover:text-white ${
                      sprint.status === "completed" ? "text-white/30" : "text-white/70"
                    }`}
                  >
                    {sprint.status === "active" && (
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"
                        aria-label="Active sprint"
                      />
                    )}
                    {sprint.code}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default SprintTree;
