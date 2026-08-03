# apps/api

Fastify server, ESM, run in dev via `tsx watch src/index.ts` (`pnpm --filter @teampulse/api dev`), port 3001. Also runnable via `docker compose up app` (see root `Dockerfile.dev`/`docker-compose.yml`), which runs the same `pnpm dev` inside a container — bind host is `0.0.0.0` there (and in native dev) so the port is reachable from outside the process. Requires a reachable Postgres (`docker compose up -d postgres`, or a local instance matching `DATABASE_URL`) to start at all.

## Entry point (`src/index.ts`)

Builds a `pg.Pool` (`src/db/pool.ts`), runs the schema migration (`src/db/schema.ts`), constructs a `PostgresTaskRepository`, then builds the Fastify instance, registers the `/health` route inline and the task routes via `taskRoutes(app, taskRepository)`, and listens on port 3001.

## Database (`src/db/pool.ts`, `src/db/schema.ts`)

`createPool()` builds a `pg.Pool` from `DATABASE_URL`, defaulting to `postgresql://user:password@localhost:5432/teampulse` (the docker-compose `postgres` service, reachable at `localhost` for host-run `pnpm dev`). The `app` docker-compose service overrides `DATABASE_URL` to use the `postgres` hostname on the compose network instead.

`runMigrations(pool)` idempotently creates `tasks` (id, title, description, assignee, status, created_at, updated_at) and `task_events` (id, task_id, event_type, payload jsonb, created_at), run on every startup. `task_events.task_id` uses `ON DELETE SET NULL` (not `CASCADE`) so a task's event history — including the `'deleted'` event itself — survives after the task row is gone. No DB-level status enum: `TASK_STATUSES` in `packages/shared` stays the single source of truth, since every write already goes through Zod. Kept in sync with `tools/mcp-teampulse/src/db/schema.ts` (both packages run their own copy defensively at startup).

## Routes (`src/routes/tasks.ts`)

`taskRoutes(app, repository)` registers, all under `/tasks`:

| Method | Path | Body | Behavior |
|---|---|---|---|
| GET | `/tasks` | — | Lists tasks. Optional `?status=` query, validated against `taskStatusSchema`. Invalid status → 400. |
| GET | `/tasks/:id` | — | Single task. Missing → 404. |
| POST | `/tasks` | `createTaskSchema` | Creates a task (always starts as `"todo"`). Invalid body → 400. Returns 201. |
| PATCH | `/tasks/:id` | `updateTaskSchema` | Partial update (title/description/assignee/status). Missing task → 404, invalid body → 400. |
| DELETE | `/tasks/:id` | — | Removes a task. Missing → 404, success → 204. |

Zod validation errors are caught in each handler and turned into `400 { error: <ZodError.flatten()> }` via the local `handleZodError` helper.

## Repository (`src/repositories/task-repository.ts`, `src/repositories/postgres-task-repository.ts`)

`TaskRepository` is the storage interface (`list`, `get`, `create`, `update`, `remove`), all async. Two implementations:

- `PostgresTaskRepository` — the production repository, constructed in `index.ts` with the shared `pg.Pool`. `create`/`update`/`remove` each run in a transaction that writes the `tasks` row and a matching `task_events` row together. `remove` inserts the `'deleted'` event *before* the `DELETE FROM tasks` (the FK requires the parent row to still exist at insert time); `ON DELETE SET NULL` then detaches the event from the row being removed within the same transaction.
- `InMemoryTaskRepository` — a `Map<string, Task>` keyed by `crypto.randomUUID()`. No longer used for production storage; kept purely as a fast, DB-less test double for `src/routes/tasks.test.ts`.

## Tests

- `src/repositories/task-repository.test.ts` — CRUD + status filtering against `InMemoryTaskRepository` directly (no HTTP layer, no DB).
- `src/repositories/postgres-task-repository.test.ts` — integration test against a real Postgres (`DATABASE_URL`, defaults to the docker-compose `postgres` service): CRUD + status filtering, plus assertions that each mutation writes the right `task_events` row and that a deleted task's event row survives with `task_id = NULL`. **Requires `docker compose up -d postgres` (or a local Postgres matching `DATABASE_URL`) running first.**
- `src/routes/tasks.test.ts` — exercises the routes through Fastify's `app.inject()` (no real socket, uses `InMemoryTaskRepository`), covering the create/list/get-404/update/delete flow and one validation-error case.

Run with `pnpm --filter @teampulse/api test`.
