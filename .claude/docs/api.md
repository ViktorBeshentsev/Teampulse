# apps/api

Fastify server, ESM, run in dev via `tsx watch src/index.ts` (`pnpm --filter @teampulse/api dev`), port 3001. Also runnable via `docker compose up app` (see root `Dockerfile.dev`/`docker-compose.yml`), which runs the same `pnpm dev` inside a container — bind host is `0.0.0.0` there (and in native dev) so the port is reachable from outside the process. Requires a reachable Postgres (`docker compose up -d postgres`, or a local instance matching `DATABASE_URL`) to start at all.

## Entry point (`src/index.ts`)

Builds a `pg.Pool` (`src/db/pool.ts`), runs the schema migration (`src/db/schema.ts`), constructs a `PostgresTaskRepository`, then builds the Fastify instance, registers the `/health` route inline and the task routes via `taskRoutes(app, taskRepository)`, and listens on port 3001.

## Database (`src/db/pool.ts`, `src/db/schema.ts`)

`createPool()` builds a `pg.Pool` from `DATABASE_URL`, defaulting to `postgresql://user:password@localhost:5432/teampulse` (the docker-compose `postgres` service, reachable at `localhost` for host-run `pnpm dev`). The `app` docker-compose service overrides `DATABASE_URL` to use the `postgres` hostname on the compose network instead.

`runMigrations(pool)` idempotently creates `tasks` (id, title, description, assignee, status, created_at, updated_at) and `task_events` (id, task_id, event_type, payload jsonb, created_at), run on every startup. `task_events.task_id` uses `ON DELETE SET NULL` (not `CASCADE`) so a task's event history — including the `'deleted'` event itself — survives after the task row is gone. No DB-level status/priority enum: `TASK_STATUSES`/`TASK_PRIORITIES` in `packages/shared` stay the single source of truth, since every write already goes through Zod. Kept in sync with `tools/mcp-teampulse/src/db/schema.ts` (both packages run their own copy defensively at startup).

Adding a column to the already-existing `tasks` table (as `priority` was) can't just be folded into the `CREATE TABLE IF NOT EXISTS` block — that's a no-op once the table exists. `SCHEMA_SQL` instead adds a separate `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'medium';` statement, still idempotent and still run every startup through the same `runMigrations` call — no separate migration-numbering mechanism was introduced. Follow this same pattern (a standalone `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`) for any future column added to a table that already shipped.

## Routes (`src/routes/tasks.ts`)

`taskRoutes(app, repository)` registers, all under `/tasks`:

| Method | Path | Body | Behavior |
|---|---|---|---|
| GET | `/tasks` | — | Lists tasks. Optional `?status=`/`?priority=` query params (combinable, ANDed), each validated against their Zod enum schema. Invalid value on either → 400. |
| GET | `/tasks/:id` | — | Single task. Missing → 404. |
| POST | `/tasks` | `createTaskSchema` | Creates a task (defaults: status `"todo"`, priority `"medium"`). Invalid body → 400. Returns 201. |
| PATCH | `/tasks/:id` | `updateTaskSchema` | Partial update (title/description/assignee/status/priority). Missing task → 404, invalid body → 400. |
| DELETE | `/tasks/:id` | — | Removes a task. Missing → 404, success → 204. |

Zod validation errors are caught in each handler and turned into `400 { error: <ZodError.flatten()> }` via the local `handleZodError` helper.

## Repository (`src/repositories/task-repository.ts`, `src/repositories/postgres-task-repository.ts`)

`TaskRepository` is the storage interface (`list(status?, priority?)`, `get`, `create`, `update`, `remove`), all async — `list`'s two filters are independent and combinable. `create` defaults `status` to `"todo"` and `priority` to `"medium"` via `input.status ?? "todo"` / `input.priority ?? "medium"` (not a Zod `.default()` — see `.claude/docs/shared.md`). Two implementations:

- `PostgresTaskRepository` — the production repository, constructed in `index.ts` with the shared `pg.Pool`. `create`/`update`/`remove` each run in a transaction that writes the `tasks` row and a matching `task_events` row together. `remove` inserts the `'deleted'` event *before* the `DELETE FROM tasks` (the FK requires the parent row to still exist at insert time); `ON DELETE SET NULL` then detaches the event from the row being removed within the same transaction.
- `InMemoryTaskRepository` — a `Map<string, Task>` keyed by `crypto.randomUUID()`. No longer used for production storage; kept purely as a fast, DB-less test double for `src/routes/tasks.test.ts`.

## Tests

- `src/repositories/task-repository.test.ts` — CRUD + status/priority filtering (independently and combined) against `InMemoryTaskRepository` directly (no HTTP layer, no DB).
- `src/repositories/postgres-task-repository.test.ts` — integration test against a real Postgres (`DATABASE_URL`, defaults to the docker-compose `postgres` service): CRUD + status/priority filtering, plus assertions that each mutation writes the right `task_events` row and that a deleted task's event row survives with `task_id = NULL`. Truncates `tasks`/`task_events` in `beforeEach` (not `afterEach`) so a non-empty table at suite start — e.g. real data from someone using the app against the same dev database — can't leak into the first test. **Requires `docker compose up -d postgres` (or a local Postgres matching `DATABASE_URL`) running first.**

  This file and `tools/mcp-teampulse`'s Postgres query tests hit the same real database with table-wide, unscoped queries (`SELECT * FROM tasks`-style assertions, no per-test row filtering). Running both packages' test scripts concurrently interleaves their inserts/truncates and produces flaky cross-contamination — this is why the root `test` script (`package.json`) passes `--workspace-concurrency=1` to `pnpm -r`, forcing every package's tests to run one at a time rather than in parallel.
- `src/routes/tasks.test.ts` — exercises the routes through Fastify's `app.inject()` (no real socket, uses `InMemoryTaskRepository`), covering the create/list/get-404/update/delete flow and one validation-error case.

Run with `pnpm --filter @teampulse/api test`.
