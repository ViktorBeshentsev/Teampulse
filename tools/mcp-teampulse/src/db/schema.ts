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
  ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
  ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'regular';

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

  ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS description TEXT;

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

  -- Epics ("is_epic" tasks rows, columnId always null), Subtasks
  -- (parent_task_id), and a task's optional Epic link — see
  -- packages/shared/src/types.ts for the public Task shape.
  ALTER TABLE tasks ADD COLUMN IF NOT EXISTS is_epic BOOLEAN NOT NULL DEFAULT false;
  ALTER TABLE tasks ADD COLUMN IF NOT EXISTS parent_task_id UUID REFERENCES tasks(id) ON DELETE CASCADE;
  ALTER TABLE tasks ADD COLUMN IF NOT EXISTS epic_id UUID REFERENCES tasks(id) ON DELETE SET NULL;

  CREATE INDEX IF NOT EXISTS tasks_parent_task_id_idx ON tasks (parent_task_id);
  CREATE INDEX IF NOT EXISTS tasks_epic_id_idx ON tasks (epic_id);
  CREATE INDEX IF NOT EXISTS tasks_is_epic_idx ON tasks (is_epic);

  -- Sprints: a real, dated iteration on top of a Board (type 'sprint',
  -- see packages/shared/src/types.ts). Owned by apps/api; mirrored here only
  -- so this package can safely be the first process to connect.
  CREATE TABLE IF NOT EXISTS sprints (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    board_id UUID NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    sprint_index INTEGER NOT NULL,
    quarter_label TEXT NOT NULL,
    sprint_number_in_quarter INTEGER NOT NULL,
    code TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'planned',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  CREATE UNIQUE INDEX IF NOT EXISTS sprints_workspace_index_idx ON sprints (workspace_id, sprint_index);
  CREATE UNIQUE INDEX IF NOT EXISTS sprints_board_id_idx ON sprints (board_id);
  CREATE INDEX IF NOT EXISTS sprints_workspace_id_idx ON sprints (workspace_id);
  CREATE UNIQUE INDEX IF NOT EXISTS sprints_one_active_per_workspace_idx ON sprints (workspace_id) WHERE status = 'active';

  -- Workspace access control + notifications: owned by apps/api (see
  -- apps/api/src/db/schema.ts for the canAccessWorkspace model and the
  -- accept/defer/dismiss state machine); mirrored here only so this package
  -- can safely be the first process to connect. This package's own queries
  -- never read or write these tables.
  CREATE TABLE IF NOT EXISTS workspace_members (
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (workspace_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS workspace_invitations (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    invited_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    invited_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    accepted_at TIMESTAMPTZ,
    dismissed_at TIMESTAMPTZ,
    prompted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  CREATE INDEX IF NOT EXISTS workspace_invitations_invited_user_id_idx ON workspace_invitations (invited_user_id);
  CREATE UNIQUE INDEX IF NOT EXISTS workspace_invitations_live_idx
    ON workspace_invitations (workspace_id, invited_user_id) WHERE accepted_at IS NULL AND dismissed_at IS NULL;

  CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    invitation_id UUID REFERENCES workspace_invitations(id) ON DELETE CASCADE,
    task_id UUID REFERENCES tasks(id) ON DELETE CASCADE,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  CREATE INDEX IF NOT EXISTS notifications_user_id_idx ON notifications (user_id);

  CREATE TABLE IF NOT EXISTS schema_backfills (
    name TEXT PRIMARY KEY,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
`;

export async function runMigrations(pool: pg.Pool): Promise<void> {
  await pool.query(SCHEMA_SQL);
}
