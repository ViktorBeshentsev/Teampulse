# apps/api

Fastify server, ESM, run in dev via `tsx watch src/index.ts` (`pnpm --filter @teampulse/api dev`), port 3001. Also runnable via `docker compose up app` (see root `Dockerfile.dev`/`docker-compose.yml`), which runs the same `pnpm dev` inside a container — bind host is `0.0.0.0` there (and in native dev) so the port is reachable from outside the process. Requires a reachable Postgres (`docker compose up -d postgres`, or a local instance matching `DATABASE_URL`) to start at all.

## Entry point (`src/index.ts`)

Builds a `pg.Pool` (`src/db/pool.ts`), runs the schema migration (`src/db/schema.ts`), constructs a `PostgresTaskRepository`, `PostgresUserRepository`, and `PostgresNoteRepository`, and a `RestGithubClient` from `loadGithubConfig()` (throws at startup if `GITHUB_PERSONAL_ACCESS_TOKEN` is unset — see Integrations below). Then builds the Fastify instance, registers the `/health` route inline, and registers `taskRoutes`, `userRoutes`, `githubRoutes`, and `noteRoutes`, and listens on port 3001.

## Database (`src/db/pool.ts`, `src/db/schema.ts`, `src/db/drizzle-schema.ts`)

`createPool()` builds a `pg.Pool` from `DATABASE_URL`, defaulting to `postgresql://user:password@localhost:5432/teampulse` (the docker-compose `postgres` service, reachable at `localhost` for host-run `pnpm dev`). The `app` docker-compose service overrides `DATABASE_URL` to use the `postgres` hostname on the compose network instead.

`runMigrations(pool)` idempotently creates `users` (id, name, email), `tasks` (id, title, description, status, priority, assignee_id, github_issue_number, github_issue_url, created_at, updated_at), `task_events` (id, task_id, event_type, payload jsonb, created_at), `notes` (id, task_id, author_id, body, created_at, updated_at), and `note_events` (id, note_id, event_type, payload jsonb, created_at), run on every startup. `tasks.assignee_id` references `users(id)`; `task_events.task_id` uses `ON DELETE SET NULL` (not `CASCADE`) so a task's event history — including the `'deleted'` event itself — survives after the task row is gone. `notes.task_id` is nullable (a note can stand alone or attach to a task) and uses `ON DELETE CASCADE` — unlike `task_events`, a note has no reason to survive as orphaned history once its task is gone. `notes.author_id` is `NOT NULL`, referencing `users(id)`. `note_events.note_id` uses `ON DELETE SET NULL`, just like `task_events.task_id` — this is a different concern from `notes.task_id`'s `CASCADE`: that FK is about a note being a child of its task, while this one is about a note's own edit/delete history outliving the note itself. One caveat: a note deleted as a cascade side-effect of its parent task being deleted produces no `'deleted'` `note_events` row, since that deletion happens entirely inside Postgres with no application code (and therefore no event-writing code) in the path — an accepted, pre-existing gap, covered by a test in `postgres-note-repository.test.ts`. No DB-level status/priority enum: `TASK_STATUSES`/`TASK_PRIORITIES` in `packages/shared` stay the single source of truth, since every write already goes through Zod. Kept in sync with `tools/mcp-teampulse/src/db/schema.ts` (both packages run their own copy defensively at startup).

Adding a column to the already-existing `tasks` table (as `priority`, `assignee_id`, and the `github_issue_*` columns were) can't just be folded into the `CREATE TABLE IF NOT EXISTS` block — that's a no-op once the table exists. `SCHEMA_SQL` instead adds a separate `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS ...` statement per column, still idempotent and still run every startup through the same `runMigrations` call — no separate migration-numbering mechanism was introduced. Follow this same pattern for any future column added to a table that already shipped. The original free-text `assignee` column was dropped (`ALTER TABLE tasks DROP COLUMN IF EXISTS assignee`) in the same change that introduced `assignee_id`.

`src/db/drizzle-schema.ts` defines `usersTable`/`tasksTable`/`taskEventsTable`/`notesTable` via `drizzle-orm/pg-core`, mirroring this DDL. It exists purely to give the repositories (below) typed Drizzle queries to run — `schema.ts`'s raw-SQL `runMigrations` remains the actual migration mechanism; there's no `drizzle-kit` migration directory.

## Routes

### `src/routes/tasks.ts` — `taskRoutes(app, repository)`, all under `/tasks`

| Method | Path | Body | Behavior |
|---|---|---|---|
| GET | `/tasks` | — | Lists tasks. Optional `?status=`/`?priority=` query params (combinable, ANDed), each validated against their Zod enum schema. Invalid value on either → 400. |
| GET | `/tasks/:id` | — | Single task. Missing → 404. |
| POST | `/tasks` | `createTaskSchema` | Creates a task (defaults: status `"todo"`, priority `"medium"`). Invalid body → 400. Returns 201. |
| PATCH | `/tasks/:id` | `updateTaskSchema` | Partial update (title/description/assigneeId/status/priority). Missing task → 404, invalid body → 400. |
| DELETE | `/tasks/:id` | — | Removes a task. Missing → 404, success → 204. |

Zod validation errors are caught in each handler and turned into `400 { error: <ZodError.flatten()> }` via the local `handleZodError` helper.

### `src/routes/notes.ts` — `noteRoutes(app, repository)`, all under `/notes`

| Method | Path | Body | Behavior |
|---|---|---|---|
| GET | `/notes` | — | Lists notes. Optional `?taskId=` filter. |
| GET | `/notes/:id` | — | Single note. Missing → 404. |
| POST | `/notes` | `createNoteSchema` | Creates a note (`taskId` optional — standalone if omitted). Invalid body → 400. Returns 201. |
| PATCH | `/notes/:id` | `updateNoteSchema` | Body-only update. Missing note → 404, invalid body → 400. |
| DELETE | `/notes/:id` | — | Removes a note. Missing → 404, success → 204. |

Same local `handleZodError` pattern as `tasks.ts`.

### `src/routes/users.ts` — `userRoutes(app, repository)`

| Method | Path | Behavior |
|---|---|---|
| GET | `/users` | Lists all users (id, name, email), ordered by name. Backs the assignee picker in `apps/web`. |

### `src/routes/github.ts` — `githubRoutes(app, repository, github)` — the Integrations module

This is the app's own GitHub REST integration, separate from the `github`/`postgres`/`mcp-teampulse` servers in `.mcp.json` (those are only reachable by the Claude Code agent, not by this running server).

| Method | Path | Behavior |
|---|---|---|
| POST | `/tasks/:id/github-issue` | Creates a GitHub issue (title/description from the task) via `GithubClient.createIssue`, stores `githubIssueNumber`/`githubIssueUrl` on the task via `repository.linkGithubIssue`, and records a `github_issue_created` `task_events` row. Missing task → 404; already-linked task → 409. Returns 201 with the updated task. |
| GET | `/tasks/:id/github-pr` | Best-effort lookup of a pull request linked to the task's issue, via the GitHub search API (`search/issues?q=repo:{repo}+type:pr+{issueNumber}`) — returns the first match's `{ state, url, title }` (`state` is `"open"`, `"closed"`, or `"merged"`), or `null` if none found. Missing task or no linked issue → 404. |

## GitHub client (`src/github/client.ts`)

`GithubClient` is the interface (`createIssue`, `findLinkedPullRequest`); `RestGithubClient` is the real implementation, calling `api.github.com` with `fetch`. `loadGithubConfig(env)` reads `GITHUB_PERSONAL_ACCESS_TOKEN` (throws if unset) and `GITHUB_REPO` (defaults to `ViktorBeshentsevNIX/Teampulse`) from the environment — never hardcoded. Route tests (`src/routes/github.test.ts`) pass a fake object satisfying the `GithubClient` interface instead of hitting the network; `src/github/client.test.ts` covers `RestGithubClient` itself against a mocked global `fetch`.

## Repositories

- `src/repositories/task-repository.ts` — `TaskRepository` is the storage interface (`list(status?, priority?)`, `get`, `create`, `update`, `remove`, `linkGithubIssue`), all async — `list`'s two filters are independent and combinable. `create` defaults `status` to `"todo"` and `priority` to `"medium"` via `input.status ?? "todo"` / `input.priority ?? "medium"` (not a Zod `.default()` — see `.claude/docs/shared.md`). `InMemoryTaskRepository` — a `Map<string, Task>` keyed by `crypto.randomUUID()` — is a fast, DB-less test double used by `src/routes/tasks.test.ts` and `src/routes/github.test.ts`.
- `src/repositories/postgres-task-repository.ts` — `PostgresTaskRepository`, the production repository, built on `drizzle-orm` (`drizzle(pool)` from `drizzle-orm/node-postgres`) against `drizzle-schema.ts`'s table definitions — no raw SQL strings. `create`/`update`/`remove`/`linkGithubIssue` each run inside `db.transaction()`, writing the `tasks` row and a matching `task_events` row together. `remove` inserts the `'deleted'` event *before* the `DELETE FROM tasks` (the FK requires the parent row to still exist at insert time); `ON DELETE SET NULL` then detaches the event from the row being removed within the same transaction. `update`'s Drizzle `.set()` is built with only the input's defined keys spread in, so omitted fields simply aren't part of the `SET` clause (equivalent to the old `COALESCE($n, column)` raw-SQL pattern).
- `src/repositories/user-repository.ts` — `UserRepository` interface (`list()`), backed by `PostgresUserRepository` (Drizzle, ordered by name).
- `src/repositories/note-repository.ts` — `NoteRepository` interface (`list(taskId?)`, `get`, `create`, `update`, `remove`), structural mirror of `TaskRepository`. `InMemoryNoteRepository` — a `Map<string, Note>` — is the DB-less test double used by `src/routes/notes.test.ts`. `update` only ever changes `body` (per `updateNoteSchema`).
- `src/repositories/postgres-note-repository.ts` — `PostgresNoteRepository`, Drizzle-backed against `notesTable` and `noteEventsTable`. `create`/`update`/`remove` each run inside `db.transaction()`, writing the `notes` row and a matching `note_events` row together — same shape as `postgres-task-repository.ts`'s transaction pattern above, including inserting the `'deleted'` event before the `DELETE FROM notes` so the FK's parent row still exists at insert time, with `ON DELETE SET NULL` then detaching it within the same transaction. `update` on a missing note returns `undefined` without writing any event (the early return happens before the event insert). A note deleted as a cascade side-effect of its task being deleted bypasses this repository entirely, so it produces no `'deleted'` `note_events` row — a pre-existing, accepted gap, not something this change fixes.

## Tests

- `src/repositories/task-repository.test.ts` — CRUD + status/priority filtering (independently and combined) + `linkGithubIssue` against `InMemoryTaskRepository` directly (no HTTP layer, no DB).
- `src/repositories/postgres-task-repository.test.ts` / `user-repository.test.ts` — integration tests against a real Postgres (`DATABASE_URL`, defaults to the docker-compose `postgres` service): CRUD + status/priority filtering, `linkGithubIssue`, plus assertions that each mutation writes the right `task_events` row and that a deleted task's event row survives with `task_id = NULL`. Truncate `tasks`/`task_events`/`users` in `beforeEach` (not `afterEach`) so a non-empty table at suite start — e.g. real data from someone using the app against the same dev database — can't leak into the first test. **Requires `docker compose up -d postgres` (or a local Postgres matching `DATABASE_URL`) running first.**

  These two files hit the same real database with table-wide, unscoped queries (no per-test row filtering) — `vitest.config.ts` sets `fileParallelism: false` so they never run concurrently against each other (same reasoning as `tools/mcp-teampulse/vitest.config.ts`). The same reasoning also applies *across* packages: `tools/mcp-teampulse`'s Postgres query tests hit the same database, which is why the root `test` script (`package.json`) passes `--workspace-concurrency=1` to `pnpm -r`, forcing every package's tests to run one at a time rather than in parallel.
- `src/routes/tasks.test.ts` — exercises the routes through Fastify's `app.inject()` (no real socket, uses `InMemoryTaskRepository`), covering the create/list/get-404/update/delete flow and one validation-error case.
- `src/routes/users.test.ts` — `GET /users` against a fake `UserRepository`.
- `src/routes/github.test.ts` — issue-creation and PR-status routes against `InMemoryTaskRepository` and a fake `GithubClient` (no network).
- `src/github/client.test.ts` — `RestGithubClient` against a mocked global `fetch`; `loadGithubConfig`'s env-var defaulting and its throw when the token is missing.
- `src/repositories/note-repository.test.ts` — CRUD + `taskId` filtering (standalone vs. attached) against `InMemoryNoteRepository`.
- `src/repositories/postgres-note-repository.test.ts` — integration test against real Postgres: CRUD, `taskId` filtering, that deleting a task cascades to delete its notes, and assertions that each mutation writes the right `note_events` row — including that a deleted note's event row survives with `note_id = NULL`, and that a task-cascaded note deletion does *not* produce a `note_events` row (documenting that gap rather than fixing it). Truncates `notes`/`note_events`/`tasks`/`task_events`/`users` in `beforeEach`. Same Postgres/concurrency requirements as the task integration tests above.
- `src/routes/notes.test.ts` — `app.inject()` against `InMemoryNoteRepository`, covering create/list/taskId-filter/get-404/update/delete/validation-error.

Run with `pnpm --filter @teampulse/api test`.

## Seeding (`src/db/seed.ts`)

`pnpm --filter @teampulse/api seed` truncates and repopulates `users`/`tasks`/`task_events` with 5 users, ~30 tasks (varied status/priority/assignee), and matching events — useful for exercising the UI and the `tools/mcp-teampulse` queries with realistic data. Requires `docker compose up -d postgres` first.
