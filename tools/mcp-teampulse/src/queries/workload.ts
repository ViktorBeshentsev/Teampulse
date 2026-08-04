import type pg from "pg";
import { TASK_STATUSES } from "@teampulse/shared";
import type { TaskStatus } from "@teampulse/shared";

export interface WorkloadRow {
  assigneeId: string | null;
  assigneeName: string | null;
  counts: Record<TaskStatus, number>;
}

function zeroedCounts(): Record<TaskStatus, number> {
  return Object.fromEntries(TASK_STATUSES.map((status) => [status, 0])) as Record<TaskStatus, number>;
}

export async function getTeamWorkload(pool: pg.Pool): Promise<WorkloadRow[]> {
  const { rows } = await pool.query<{
    assignee_id: string | null;
    assignee_name: string | null;
    status: TaskStatus;
    count: string;
  }>(
    `SELECT t.assignee_id, u.name AS assignee_name, t.status, COUNT(*)::int AS count
     FROM tasks t
     LEFT JOIN users u ON u.id = t.assignee_id
     GROUP BY t.assignee_id, u.name, t.status`,
  );

  const byAssignee = new Map<string | null, WorkloadRow>();
  for (const row of rows) {
    const existing = byAssignee.get(row.assignee_id);
    const entry = existing ?? {
      assigneeId: row.assignee_id,
      assigneeName: row.assignee_name,
      counts: zeroedCounts(),
    };
    entry.counts[row.status] = Number(row.count);
    byAssignee.set(row.assignee_id, entry);
  }

  return [...byAssignee.values()];
}
