import type pg from "pg";
import type { TaskStatus } from "@teampulse/shared";

export interface StaleTask {
  id: string;
  title: string;
  status: TaskStatus;
  assignee: string | null;
  lastEventAt: string | null;
}

interface StaleTaskRow {
  id: string;
  title: string;
  status: TaskStatus;
  assignee: string | null;
  last_event_at: Date | null;
}

export async function findStaleTasks(pool: pg.Pool, days: number): Promise<StaleTask[]> {
  const { rows } = await pool.query<StaleTaskRow>(
    `SELECT t.id, t.title, t.status, t.assignee, MAX(e.created_at) AS last_event_at
     FROM tasks t
     LEFT JOIN task_events e ON e.task_id = t.id
     GROUP BY t.id, t.title, t.status, t.assignee
     HAVING MAX(e.created_at) IS NULL
         OR MAX(e.created_at) < now() - make_interval(days => $1::int)
     ORDER BY last_event_at NULLS FIRST`,
    [days],
  );

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    status: row.status,
    assignee: row.assignee,
    lastEventAt: row.last_event_at ? row.last_event_at.toISOString() : null,
  }));
}
