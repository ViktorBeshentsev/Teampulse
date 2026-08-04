import type pg from "pg";
import type { TaskStatus } from "@teampulse/shared";

export interface StaleTask {
  id: string;
  title: string;
  status: TaskStatus;
  assigneeId: string | null;
  assigneeName: string | null;
  lastEventAt: string | null;
}

interface StaleTaskRow {
  id: string;
  title: string;
  status: TaskStatus;
  assignee_id: string | null;
  assignee_name: string | null;
  last_event_at: Date | null;
}

export async function findStaleTasks(pool: pg.Pool, days: number): Promise<StaleTask[]> {
  const { rows } = await pool.query<StaleTaskRow>(
    `SELECT t.id, t.title, t.status, t.assignee_id, u.name AS assignee_name, MAX(e.created_at) AS last_event_at
     FROM tasks t
     LEFT JOIN users u ON u.id = t.assignee_id
     LEFT JOIN task_events e ON e.task_id = t.id
     GROUP BY t.id, t.title, t.status, t.assignee_id, u.name
     HAVING MAX(e.created_at) IS NULL
         OR MAX(e.created_at) < now() - make_interval(days => $1::int)
     ORDER BY last_event_at NULLS FIRST`,
    [days],
  );

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    status: row.status,
    assigneeId: row.assignee_id,
    assigneeName: row.assignee_name,
    lastEventAt: row.last_event_at ? row.last_event_at.toISOString() : null,
  }));
}
