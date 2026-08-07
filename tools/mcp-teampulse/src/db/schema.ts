import type pg from "pg";

// Keep in sync with apps/api/src/db/schema.ts — both packages run this DDL
// defensively on startup since either may be the first to connect.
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

  -- Workspaces/boards/board_columns: Jira-style project structure, owned by
  -- apps/api (which also seeds a Default workspace/Main board and backfills
  -- pre-existing tasks — see apps/api/src/db/schema.ts). This package only
  -- needs the DDL mirrored so it can safely be the first process to connect;
  -- its own queries (workload.ts/stale-tasks.ts) keep reading the legacy
  -- tasks.status column and don't touch these new tables.
  CREATE TABLE IF NOT EXISTS workspaces (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL,
    key TEXT NOT NULL UNIQUE,
    next_ticket_number INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  CREATE TABLE IF NOT EXISTS boards (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    position INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  ALTER TABLE boards ADD COLUMN IF NOT EXISTS type TEXT NOT NULL DEFAULT 'kanban';

  CREATE INDEX IF NOT EXISTS boards_workspace_id_idx ON boards (workspace_id);

  CREATE TABLE IF NOT EXISTS board_columns (
    id UUID PRIMARY KEY,
    board_id UUID NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    position INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  CREATE INDEX IF NOT EXISTS board_columns_board_id_idx ON board_columns (board_id);

  ALTER TABLE tasks ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES workspaces(id);
  ALTER TABLE tasks ADD COLUMN IF NOT EXISTS column_id UUID REFERENCES board_columns(id);
  ALTER TABLE tasks ADD COLUMN IF NOT EXISTS key TEXT;
  ALTER TABLE tasks ADD COLUMN IF NOT EXISTS story_points INTEGER;

  CREATE INDEX IF NOT EXISTS tasks_workspace_id_idx ON tasks (workspace_id);
  CREATE INDEX IF NOT EXISTS tasks_column_id_idx ON tasks (column_id);
  CREATE INDEX IF NOT EXISTS tasks_key_idx ON tasks (key);

  ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_workspace_id_fkey;
  ALTER TABLE tasks ADD CONSTRAINT tasks_workspace_id_fkey
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE;
  ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_column_id_fkey;
  ALTER TABLE tasks ADD CONSTRAINT tasks_column_id_fkey
    FOREIGN KEY (column_id) REFERENCES board_columns(id) ON DELETE CASCADE;
`;

export async function runMigrations(pool: pg.Pool): Promise<void> {
  await pool.query(SCHEMA_SQL);
}
