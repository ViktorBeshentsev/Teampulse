import type pg from "pg";

// Keep in sync with tools/mcp-teampulse/src/db/schema.ts — both packages run
// this DDL defensively on startup since either may be the first to connect.
export const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE
  );

  ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;

  CREATE TABLE IF NOT EXISTS tasks (
    id UUID PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  ALTER TABLE tasks ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'medium';
  ALTER TABLE tasks ADD COLUMN IF NOT EXISTS assignee_id UUID REFERENCES users(id);
  ALTER TABLE tasks ADD COLUMN IF NOT EXISTS github_issue_number INTEGER;
  ALTER TABLE tasks ADD COLUMN IF NOT EXISTS github_issue_url TEXT;
  ALTER TABLE tasks DROP COLUMN IF EXISTS assignee;

  CREATE TABLE IF NOT EXISTS task_events (
    id BIGSERIAL PRIMARY KEY,
    task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL,
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  CREATE INDEX IF NOT EXISTS task_events_task_id_idx ON task_events (task_id);
  CREATE INDEX IF NOT EXISTS task_events_created_at_idx ON task_events (created_at);

  CREATE TABLE IF NOT EXISTS notes (
    id UUID PRIMARY KEY,
    task_id UUID REFERENCES tasks(id) ON DELETE CASCADE,
    author_id UUID NOT NULL REFERENCES users(id),
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  CREATE INDEX IF NOT EXISTS notes_task_id_idx ON notes (task_id);

  CREATE TABLE IF NOT EXISTS note_events (
    id BIGSERIAL PRIMARY KEY,
    note_id UUID REFERENCES notes(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL,
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  CREATE INDEX IF NOT EXISTS note_events_note_id_idx ON note_events (note_id);
  CREATE INDEX IF NOT EXISTS note_events_created_at_idx ON note_events (created_at);
`;

export async function runMigrations(pool: pg.Pool): Promise<void> {
  await pool.query(SCHEMA_SQL);
}
