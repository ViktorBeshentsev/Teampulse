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

  -- Workspaces/boards/board_columns: Jira-style project structure. tasks.status
  -- (above) is kept as a legacy, best-effort mirror of each task's column
  -- position — apps/api writes it, tools/mcp-teampulse's workload/stale-task
  -- queries still read it — rather than being dropped in this change.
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

  -- "kanban" (default, column-based) or "backlog" (flat issue list, no
  -- visible columns) — immutable after creation, see packages/shared/src/types.ts.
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

  -- The two ALTER ... ADD COLUMN statements above only set ON DELETE CASCADE
  -- for a column created fresh — re-running them against a DB where the
  -- column (and its default NO ACTION FK) already exists is a no-op, so this
  -- re-adds both constraints with CASCADE every startup: without it, deleting
  -- a board/workspace that still has tasks fails with a foreign-key
  -- violation instead of cascading, since NO ACTION blocks the delete.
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
  -- see packages/shared/src/types.ts). sprint_index is the source of truth
  -- for the date-math formula (apps/api/src/services/sprint-dates.ts);
  -- code/quarter_label are denormalized display columns computed once at
  -- creation. DATE (not TIMESTAMPTZ) avoids timezone-shift-by-a-day bugs in
  -- the "end_date < today" auto-completion comparison.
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
  -- Partial index — only "active" rows participate — makes two active
  -- sprints in the same workspace impossible at the DB level, closing the
  -- check-then-act race the PATCH /sprints/:id route's own pre-check can't.
  CREATE UNIQUE INDEX IF NOT EXISTS sprints_one_active_per_workspace_idx ON sprints (workspace_id) WHERE status = 'active';

  -- Workspace access control: a workspace is only visible to admin/moderator
  -- (who bypass membership entirely, see canAccessWorkspace in
  -- apps/api/src/auth/workspace-access.ts) or a regular user listed here.
  CREATE TABLE IF NOT EXISTS workspace_members (
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (workspace_id, user_id)
  );

  -- accepted_at/dismissed_at/prompted_at are independent nullable timestamps,
  -- not a status enum — see grandfatherWorkspaceMembersIfNeeded's comment and
  -- .claude/docs/api.md for the full accept/defer/dismiss state machine.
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
  -- One "live" (undecided) invitation per (workspace, user) at a time — same
  -- partial-unique-index idiom as sprints_one_active_per_workspace_idx above.
  CREATE UNIQUE INDEX IF NOT EXISTS workspace_invitations_live_idx
    ON workspace_invitations (workspace_id, invited_user_id) WHERE accepted_at IS NULL AND dismissed_at IS NULL;

  -- Nullable FK columns (not a jsonb payload) per notification type, so a
  -- notification's display data (workspace name, task title, ...) is always
  -- looked up live rather than a snapshot going stale after a rename.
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

  -- A generic marker table for one-off migrations that must run exactly once,
  -- ever — unlike seedDefaultWorkspaceIfMissing/promoteEarliestUserToAdminIfNoneExists
  -- below, which are perpetual self-healing invariants safe to re-check every
  -- startup, grandfatherWorkspaceMembersIfNeeded must NOT re-fire just because
  -- workspace_members happens to be empty again (e.g. after a dev-seed
  -- TRUNCATE ... CASCADE users), so its completion is tracked here instead.
  CREATE TABLE IF NOT EXISTS schema_backfills (
    name TEXT PRIMARY KEY,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
`;

// A CHECK constraint can't use "ADD CONSTRAINT IF NOT EXISTS" in Postgres, so
// this mirrors the tasks_workspace_id_fkey pattern above: drop then
// unconditionally re-add, safe to run every startup.
const NOTIFICATIONS_TYPE_SHAPE_CHECK_SQL = `
  ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_shape_check;
  ALTER TABLE notifications ADD CONSTRAINT notifications_type_shape_check CHECK (
    (type = 'workspace_invitation' AND invitation_id IS NOT NULL AND task_id IS NULL) OR
    (type = 'task_assigned' AND task_id IS NOT NULL AND invitation_id IS NULL)
  );
`;

const DEFAULT_WORKSPACE_KEY = "DEF";

// Legacy status labels in column order — used only to seed the Default
// workspace's Main board and to backfill pre-existing tasks' column_id/key.
const DEFAULT_COLUMN_LABELS = ["Todo", "In Progress", "Review", "Done"];

export async function runMigrations(pool: pg.Pool): Promise<void> {
  await pool.query(SCHEMA_SQL);
  await pool.query(NOTIFICATIONS_TYPE_SHAPE_CHECK_SQL);
  await seedDefaultWorkspaceIfMissing(pool);
  await backfillTaskColumnsIfNeeded(pool);
  await removeEmptyKanbanBoards(pool);
  await promoteEarliestUserToAdminIfNoneExists(pool);
  await grandfatherWorkspaceMembersIfNeeded(pool);
}

const GRANDFATHER_WORKSPACE_MEMBERS_BACKFILL = "grandfather_workspace_members";

// One-time-ever backfill so nobody using the app before workspace-level
// access control shipped loses access to a workspace they already use —
// every user that already exists becomes a member of every workspace that
// already exists. Gated on schema_backfills, NOT on "is workspace_members
// currently empty": that table can legitimately empty out again later (e.g.
// db/seed.ts's TRUNCATE ... CASCADE users wipes it via cascade), which would
// wrongly re-trigger a full re-backfill — including for users/workspaces
// created long after rollout, defeating the point of invitations going
// forward. See .claude/docs/api.md for the full reasoning.
async function grandfatherWorkspaceMembersIfNeeded(pool: pg.Pool): Promise<void> {
  const { rows } = await pool.query("SELECT 1 FROM schema_backfills WHERE name = $1", [
    GRANDFATHER_WORKSPACE_MEMBERS_BACKFILL,
  ]);
  if (rows.length > 0) {
    return;
  }
  await pool.query(`
    INSERT INTO workspace_members (workspace_id, user_id)
    SELECT w.id, u.id FROM workspaces w CROSS JOIN users u
    ON CONFLICT DO NOTHING
  `);
  await pool.query("INSERT INTO schema_backfills (name) VALUES ($1) ON CONFLICT DO NOTHING", [
    GRANDFATHER_WORKSPACE_MEMBERS_BACKFILL,
  ]);
}

// Ensures the system always has at least one admin. New registrations get
// their role assigned in UserRepository.create() (the first-ever user
// becomes admin there); this runs on every startup as a safety net —
// backfilling a pre-existing DB from before the `role` column existed (every
// row defaulted to 'regular'), and self-healing if the system is ever left
// with zero admins (e.g. the only admin demoted themselves). The NOT EXISTS
// guard is a no-op as soon as any admin exists, so it never double-promotes.
async function promoteEarliestUserToAdminIfNoneExists(pool: pg.Pool): Promise<void> {
  await pool.query(`
    UPDATE users SET role = 'admin'
    WHERE id = (SELECT id FROM users ORDER BY created_at ASC LIMIT 1)
      AND NOT EXISTS (SELECT 1 FROM users WHERE role = 'admin')
  `);
}

async function seedDefaultWorkspaceIfMissing(pool: pg.Pool): Promise<void> {
  const { rows } = await pool.query("SELECT id FROM workspaces LIMIT 1");
  if (rows.length > 0) {
    return;
  }

  const workspaceId = crypto.randomUUID();
  const boardId = crypto.randomUUID();
  await pool.query(
    "INSERT INTO workspaces (id, name, key, next_ticket_number) VALUES ($1, $2, $3, 1)",
    [workspaceId, "Default", DEFAULT_WORKSPACE_KEY],
  );
  await pool.query("INSERT INTO boards (id, workspace_id, name, position) VALUES ($1, $2, $3, 0)", [
    boardId,
    workspaceId,
    "Main",
  ]);
  for (const [index, label] of DEFAULT_COLUMN_LABELS.entries()) {
    await pool.query("INSERT INTO board_columns (id, board_id, label, position) VALUES ($1, $2, $3, $4)", [
      crypto.randomUUID(),
      boardId,
      label,
      index,
    ]);
  }
}

async function backfillTaskColumnsIfNeeded(pool: pg.Pool): Promise<void> {
  const { rows: pending } = await pool.query<{ id: string; status: string }>(
    "SELECT id, status FROM tasks WHERE column_id IS NULL ORDER BY created_at ASC",
  );
  if (pending.length === 0) {
    return;
  }

  const { rows: workspaceRows } = await pool.query<{ id: string; next_ticket_number: number }>(
    "SELECT id, next_ticket_number FROM workspaces WHERE key = $1",
    [DEFAULT_WORKSPACE_KEY],
  );
  const workspace = workspaceRows[0];
  if (!workspace) {
    // Shouldn't happen — seedDefaultWorkspaceIfMissing runs just before this
    // in the same runMigrations() call.
    return;
  }

  const { rows: columnRows } = await pool.query<{ id: string; label: string }>(
    `SELECT bc.id, bc.label FROM board_columns bc
     JOIN boards b ON b.id = bc.board_id
     WHERE b.workspace_id = $1
     ORDER BY bc.position ASC`,
    [workspace.id],
  );
  const statusToColumnId: Record<string, string | undefined> = {
    todo: columnRows[0]?.id,
    in_progress: columnRows[1]?.id,
    review: columnRows[2]?.id,
    done: columnRows[3]?.id,
  };

  let ticketNumber = workspace.next_ticket_number;
  for (const task of pending) {
    const columnId = statusToColumnId[task.status] ?? columnRows[0]?.id;
    const key = `${DEFAULT_WORKSPACE_KEY}-${ticketNumber}`;
    await pool.query("UPDATE tasks SET workspace_id = $1, column_id = $2, key = $3 WHERE id = $4", [
      workspace.id,
      columnId,
      key,
      task.id,
    ]);
    ticketNumber += 1;
  }
  await pool.query("UPDATE workspaces SET next_ticket_number = $1 WHERE id = $2", [
    ticketNumber,
    workspace.id,
  ]);
}

// A general-purpose "kanban" board (the removed "Main" board and anything
// like it) is no longer a product concept — no `apps/web` UI creates one
// anymore. Runs on every startup to clean up leftovers from before that
// change, and from this file's own legacy seed above if it ever seeds a
// "Main" board that ends up with no tasks in it. Only ever removes a kanban
// board with zero tasks referencing any of its columns — board_columns and
// tasks both cascade off a deleted board, so this would destroy real data if
// it matched a non-empty one, hence the NOT EXISTS guard.
async function removeEmptyKanbanBoards(pool: pg.Pool): Promise<void> {
  await pool.query(`
    DELETE FROM boards b
    WHERE b.type = 'kanban'
      AND NOT EXISTS (
        SELECT 1 FROM board_columns bc
        JOIN tasks t ON t.column_id = bc.id
        WHERE bc.board_id = b.id
      )
  `);
}
