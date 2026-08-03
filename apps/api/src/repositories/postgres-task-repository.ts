import type pg from "pg";
import type {
  CreateTaskInput,
  Task,
  TaskPriority,
  TaskStatus,
  UpdateTaskInput,
} from "@teampulse/shared";
import type { TaskRepository } from "./task-repository.js";

interface TaskRow {
  id: string;
  title: string;
  description: string | null;
  assignee: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  created_at: Date;
  updated_at: Date;
}

function mapRow(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? undefined,
    assignee: row.assignee ?? undefined,
    status: row.status,
    priority: row.priority,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export class PostgresTaskRepository implements TaskRepository {
  constructor(private readonly pool: pg.Pool) {}

  async list(status?: TaskStatus, priority?: TaskPriority): Promise<Task[]> {
    const conditions: string[] = [];
    const params: (TaskStatus | TaskPriority)[] = [];
    if (status) {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }
    if (priority) {
      params.push(priority);
      conditions.push(`priority = $${params.length}`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const { rows } = await this.pool.query<TaskRow>(`SELECT * FROM tasks ${where} ORDER BY created_at`, params);
    return rows.map(mapRow);
  }

  async get(id: string): Promise<Task | undefined> {
    const { rows } = await this.pool.query<TaskRow>(`SELECT * FROM tasks WHERE id = $1`, [id]);
    return rows[0] ? mapRow(rows[0]) : undefined;
  }

  async create(input: CreateTaskInput): Promise<Task> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const id = crypto.randomUUID();
      const status = input.status ?? "todo";
      const priority = input.priority ?? "medium";
      const { rows } = await client.query<TaskRow>(
        `INSERT INTO tasks (id, title, description, assignee, status, priority)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [id, input.title, input.description ?? null, input.assignee ?? null, status, priority],
      );
      const task = mapRow(rows[0]);
      await client.query(
        `INSERT INTO task_events (task_id, event_type, payload) VALUES ($1, 'created', $2)`,
        [id, JSON.stringify(task)],
      );
      await client.query("COMMIT");
      return task;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async update(id: string, input: UpdateTaskInput): Promise<Task | undefined> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query<TaskRow>(
        `UPDATE tasks SET
           title = COALESCE($2, title),
           description = COALESCE($3, description),
           assignee = COALESCE($4, assignee),
           status = COALESCE($5, status),
           priority = COALESCE($6, priority),
           updated_at = now()
         WHERE id = $1
         RETURNING *`,
        [
          id,
          input.title ?? null,
          input.description ?? null,
          input.assignee ?? null,
          input.status ?? null,
          input.priority ?? null,
        ],
      );
      if (rows.length === 0) {
        await client.query("ROLLBACK");
        return undefined;
      }
      const task = mapRow(rows[0]);
      await client.query(
        `INSERT INTO task_events (task_id, event_type, payload) VALUES ($1, 'updated', $2)`,
        [id, JSON.stringify(task)],
      );
      await client.query("COMMIT");
      return task;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async remove(id: string): Promise<boolean> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query<TaskRow>(`SELECT * FROM tasks WHERE id = $1`, [id]);
      if (rows.length === 0) {
        await client.query("ROLLBACK");
        return false;
      }
      // The event must be inserted before the DELETE — the FK requires the
      // parent row to still exist at insert time. ON DELETE SET NULL then
      // detaches it from the row being removed within this same transaction.
      await client.query(
        `INSERT INTO task_events (task_id, event_type, payload) VALUES ($1, 'deleted', $2)`,
        [id, JSON.stringify(mapRow(rows[0]))],
      );
      await client.query(`DELETE FROM tasks WHERE id = $1`, [id]);
      await client.query("COMMIT");
      return true;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
