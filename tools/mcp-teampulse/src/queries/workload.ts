import type pg from "pg";
import { TASK_STATUSES } from "@teampulse/shared";
import type { TaskStatus } from "@teampulse/shared";

export interface WorkloadRow {
  assignee: string | null;
  counts: Record<TaskStatus, number>;
}

function zeroedCounts(): Record<TaskStatus, number> {
  return Object.fromEntries(TASK_STATUSES.map((status) => [status, 0])) as Record<TaskStatus, number>;
}

export async function getTeamWorkload(pool: pg.Pool): Promise<WorkloadRow[]> {
  const { rows } = await pool.query<{ assignee: string | null; status: TaskStatus; count: string }>(
    `SELECT assignee, status, COUNT(*)::int AS count FROM tasks GROUP BY assignee, status`,
  );

  const byAssignee = new Map<string | null, Record<TaskStatus, number>>();
  for (const row of rows) {
    const counts = byAssignee.get(row.assignee) ?? zeroedCounts();
    counts[row.status] = Number(row.count);
    byAssignee.set(row.assignee, counts);
  }

  return [...byAssignee.entries()].map(([assignee, counts]) => ({ assignee, counts }));
}
