# apps/api

Fastify server, ESM, run in dev via `tsx watch src/index.ts` (`pnpm --filter @teampulse/api dev`), port 3001. Also runnable via `docker compose up app` (see root `Dockerfile.dev`/`docker-compose.yml`), which runs the same `pnpm dev` inside a container — bind host is `0.0.0.0` there (and in native dev) so the port is reachable from outside the process.

## Entry point (`src/index.ts`)

Builds a Fastify instance, constructs a single `InMemoryTaskRepository`, registers the `/health` route inline and the task routes via `taskRoutes(app, taskRepository)`, then listens on port 3001.

## Routes (`src/routes/tasks.ts`)

`taskRoutes(app, repository)` registers, all under `/tasks`:

| Method | Path | Body | Behavior |
|---|---|---|---|
| GET | `/tasks` | — | Lists tasks. Optional `?status=` query, validated against `taskStatusSchema`. Invalid status → 400. |
| GET | `/tasks/:id` | — | Single task. Missing → 404. |
| POST | `/tasks` | `createTaskSchema` | Creates a task (always starts as `"todo"`). Invalid body → 400. Returns 201. |
| PATCH | `/tasks/:id` | `updateTaskSchema` | Partial update (title/description/status). Missing task → 404, invalid body → 400. |
| DELETE | `/tasks/:id` | — | Removes a task. Missing → 404, success → 204. |

Zod validation errors are caught in each handler and turned into `400 { error: <ZodError.flatten()> }` via the local `handleZodError` helper.

## Repository (`src/repositories/task-repository.ts`)

`TaskRepository` is the storage interface (`list`, `get`, `create`, `update`, `remove`). `InMemoryTaskRepository` is the only implementation — a `Map<string, Task>` keyed by `crypto.randomUUID()`, process-local and reset on restart. There is no database; if persistence is ever needed, implement `TaskRepository` against a real store and swap it in at the `apps/api/src/index.ts` construction site rather than changing the route handlers.

## Tests

- `src/repositories/task-repository.test.ts` — CRUD + status filtering against `InMemoryTaskRepository` directly (no HTTP layer).
- `src/routes/tasks.test.ts` — exercises the routes through Fastify's `app.inject()` (no real socket), covering the create/list/get-404/update/delete flow and one validation-error case.

Run with `pnpm --filter @teampulse/api test`.
