import type { Sprint } from "@teampulse/shared";

// Shared by SprintTree.tsx (sidebar) and WorkspaceOverviewPage.tsx (the
// same quarter-grouped sprint list, rendered at two different scales) so
// the grouping logic itself never drifts between the two.
export function groupByQuarter(sprints: Sprint[]): Map<string, Sprint[]> {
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
export function currentQuarterLabel(): string {
  const now = new Date();
  const quarter = Math.floor(now.getUTCMonth() / 3) + 1;
  return `${now.getUTCFullYear()}Q${quarter}`;
}
