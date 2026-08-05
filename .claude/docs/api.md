# apps/api

Fastify server, ESM, run in dev via `tsx watch src/index.ts` (`pnpm --filter @teampulse/api dev`), port 3001. Also runnable via `docker compose up app` (see root `Dockerfile.dev`/`docker-compose.yml`), which runs the same `pnpm dev` inside a container — bind host is `0.0.0.0` there (and in native dev) so the port is reachable from outside the process. Requires a reachable Postgres (`docker compose up -d postgres`, or a local instance matching `DATABASE_URL`) to start at all.

## Entry point (`src/index.ts`)

Builds the Fastify instance, then loads the JWT auth config via `loadAuthConfig()` (throws at startup if `JWT_SECRET` is unset — same fail-fast treatment as the GitHub token check below). Builds a `pg.Pool` (`src/db/pool.ts`), runs the schema migration (`src/db/schema.ts`), constructs a `PostgresTaskRepository`, `PostgresUserRepository` (`src/repositories/postgres-user-repository.ts`), and `PostgresNoteRepository`, and a `RestGithubClient` from `loadGithubConfig()` (throws at startup if `GITHUB_PERSONAL_ACCESS_TOKEN` is unset — see Integrations below). Registers `@fastify/cookie` and `@fastify/jwt` (configured with the loaded secret/expiry and cookie-based token extraction from the `token` cookie) before any routes — see Auth below. Then registers the `/health` route inline, and registers `taskRoutes`, `userRoutes`, `githubRoutes`, `noteRoutes`, and `authRoutes`, and listens on port 3001.

## Database (`src/db/pool.ts`, `src/db/schema.ts`, `src/db/drizzle-schema.ts`)

`createPool()` builds a `pg.Pool` from `DATABASE_URL`, defaulting to `postgresql://user:password@localhost:5432/teampulse` (the docker-compose `postgres` service, reachable at `localhost` for host-run `pnpm dev`). The `app` docker-compose service overrides `DATABASE_URL` to use the `postgres` hostname on the compose network instead.

`runMigrations(pool)` idempotently creates `users` (id, name, email), plus a separate idempotent `ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT` (same pattern as `tasks.priority`/`assignee_id` below — folding it into the `CREATE TABLE IF NOT EXISTS` block would be a no-op once the table already exists). The column is nullable at the DB level; enforcement of "a password is required" happens at the `POST /auth/register` route via `registerSchema` (`.claude/docs/shared.md`), not a DB constraint — same division of responsibility as status/priority validation. It's read only by `PostgresUserRepository.findByEmail` (login) and written only by registration/seeding, never returned to a client. `tasks` (id, title, description, status, priority, assignee_id, github_issue_number, github_issue_url, created_at, updated_at), `task_events` (id, task_id, event_type, payload jsonb, created_at), `notes` (id, task_id, author_id, body, created_at, updated_at), and `note_events` (id, note_id, event_type, payload jsonb, created_at), run on every startup. `tasks.assignee_id` references `users(id)`; `task_events.task_id` uses `ON DELETE SET NULL` (not `CASCADE`) so a task's event history — including the `'deleted'` event itself — survives after the task row is gone. `notes.task_id` is nullable (a note can stand alone or attach to a task) and uses `ON DELETE CASCADE` — unlike `task_events`, a note has no reason to survive as orphaned history once its task is gone. `notes.author_id` is `NOT NULL`, referencing `users(id)`. `note_events.note_id` uses `ON DELETE SET NULL`, just like `task_events.task_id` — this is a different concern from `notes.task_id`'s `CASCADE`: that FK is about a note being a child of its task, while this one is about a note's own edit/delete history outliving the note itself. One caveat: a note deleted as a cascade side-effect of its parent task being deleted produces no `'deleted'` `note_events` row, since that deletion happens entirely inside Postgres with no application code (and therefore no event-writing code) in the path — an accepted, pre-existing gap, covered by a test in `postgres-note-repository.test.ts`. No DB-level status/priority enum: `TASK_STATUSES`/`TASK_PRIORITIES` in `packages/shared` stay the single source of truth, since every write already goes through Zod. Kept in sync with `tools/mcp-teampulse/src/db/schema.ts` (both packages run their own copy defensively at startup).

Adding a column to the already-existing `tasks` table (as `priority`, `assignee_id`, and the `github_issue_*` columns were) can't just be folded into the `CREATE TABLE IF NOT EXISTS` block — that's a no-op once the table exists. `SCHEMA_SQL` instead adds a separate `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS ...` statement per column, still idempotent and still run every startup through the same `runMigrations` call — no separate migration-numbering mechanism was introduced. Follow this same pattern for any future column added to a table that already shipped. The original free-text `assignee` column was dropped (`ALTER TABLE tasks DROP COLUMN IF EXISTS assignee`) in the same change that introduced `assignee_id`.

`src/db/drizzle-schema.ts` defines `usersTable`/`tasksTable`/`taskEventsTable`/`notesTable` via `drizzle-orm/pg-core`, mirroring this DDL. It exists purely to give the repositories (below) typed Drizzle queries to run — `schema.ts`'s raw-SQL `runMigrations` remains the actual migration mechanism; there's no `drizzle-kit` migration directory.

## Routes

### `src/routes/tasks.ts` — `taskRoutes(app, repository)`, all under `/tasks`

| Method | Path | Auth | Body | Behavior |
|---|---|---|---|---|
| GET | `/tasks` | no | — | Lists tasks. Optional `?status=`/`?priority=` query params (combinable, ANDed), each validated against their Zod enum schema. Invalid value on either → 400. |
| GET | `/tasks/:id` | no | — | Single task. Missing → 404. |
| POST | `/tasks` | yes | `createTaskSchema` | Creates a task (defaults: status `"todo"`, priority `"medium"`). Invalid body → 400. Returns 201. |
| PATCH | `/tasks/:id` | yes | `updateTaskSchema` | Partial update (title/description/assigneeId/status/priority). Missing task → 404, invalid body → 400. |
| DELETE | `/tasks/:id` | yes | — | Removes a task. Missing → 404, success → 204. |

`POST`/`PATCH`/`DELETE` all carry `{ preHandler: requireAuth }` (see Auth below); an unauthenticated request gets a 401 before the handler runs. Both `GET`s stay public. Zod validation errors are caught in each handler and turned into `400 { error: <ZodError.flatten()> }` via the local `handleZodError` helper.

### `src/routes/notes.ts` — `noteRoutes(app, repository)`, all under `/notes`

| Method | Path | Auth | Body | Behavior |
|---|---|---|---|---|
| GET | `/notes` | no | — | Lists notes. Optional `?taskId=` filter. |
| GET | `/notes/:id` | no | — | Single note. Missing → 404. |
| POST | `/notes` | yes | `createNoteSchema` | Creates a note (`taskId` optional — standalone if omitted). Invalid body → 400. Returns 201. |
| PATCH | `/notes/:id` | yes | `updateNoteSchema` | Body-only update. Missing note → 404, invalid body → 400. |
| DELETE | `/notes/:id` | yes | — | Removes a note. Missing → 404, success → 204. |

`POST`/`PATCH`/`DELETE` all carry `{ preHandler: requireAuth }`; both `GET`s stay public. `createNoteSchema.authorId` is optional on the wire (`.claude/docs/shared.md`) but the `POST` handler never trusts a client-supplied value — it always sets `authorId: request.user.id` from the verified JWT before calling `repository.create()`, so a note's author is always the actual logged-in caller. Same local `handleZodError` pattern as `tasks.ts`.

### `src/routes/auth.ts` — `authRoutes(app, repository)`

| Method | Path | Auth | Behavior |
|---|---|---|---|
| POST | `/auth/register` | no | Validates `registerSchema`, hashes the password (`hashPassword`), calls `repository.create()`. Duplicate email → 409 `{ error: "Email already registered" }` (`DuplicateEmailError`). Invalid body → 400. Success → 201 + the public `User` + sets the auth cookie. |
| POST | `/auth/login` | no | Validates `loginSchema`, looks up the user by email, verifies the password (`verifyPassword`) against its `passwordHash`. Unknown email and wrong password both → 401 `{ error: "Invalid email or password" }` — the same generic message either way, so the response never reveals whether an email is registered. Success → 200 + the public `User` + sets the auth cookie. |
| POST | `/auth/logout` | no | Clears the `token` cookie. Returns 204. |
| GET | `/auth/me` | yes | Returns the current user (looked up fresh via `repository.get(request.user.id)`, not just the JWT payload). 401 if unauthenticated or if the id from the token no longer resolves to a user. |

Same local `handleZodError` pattern as `tasks.ts`/`notes.ts`. See Auth below for `requireAuth`, the cookie/JWT configuration, and password hashing.

### `src/routes/users.ts` — `userRoutes(app, repository)`

| Method | Path | Behavior |
|---|---|---|
| GET | `/users` | Lists all users (id, name, email), ordered by name. Backs the assignee picker in `apps/web`. |

### `src/routes/github.ts` — `githubRoutes(app, repository, github)` — the Integrations module

This is the app's own GitHub REST integration, separate from the `github`/`postgres`/`mcp-teampulse` servers in `.mcp.json` (those are only reachable by the Claude Code agent, not by this running server).

| Method | Path | Auth | Behavior |
|---|---|---|---|
| POST | `/tasks/:id/github-issue` | yes | Creates a GitHub issue (title/description from the task) via `GithubClient.createIssue`, stores `githubIssueNumber`/`githubIssueUrl` on the task via `repository.linkGithubIssue`, and records a `github_issue_created` `task_events` row. Missing task → 404; already-linked task → 409. Returns 201 with the updated task. |
| GET | `/tasks/:id/github-pr` | no | Best-effort lookup of a pull request linked to the task's issue, via the GitHub search API (`search/issues?q=repo:{repo}+type:pr+{issueNumber}`) — returns the first match's `{ state, url, title }` (`state` is `"open"`, `"closed"`, or `"merged"`), or `null` if none found. Missing task or no linked issue → 404. |

`POST /tasks/:id/github-issue` carries `{ preHandler: requireAuth }`; the PR-status lookup stays public like the other `GET`s.

## Auth (`src/auth/`)

Email+password authentication with a JWT stored in an httpOnly cookie — no server-side session table.

- `src/auth/password.ts` — `hashPassword`/`verifyPassword`, thin wrappers over `bcryptjs` (12 salt rounds). `bcryptjs` (pure JS) was chosen over native `bcrypt` because `Dockerfile.dev` is `node:20-slim` with no build toolchain, so a native module risks a broken container install for a negligible performance difference at this app's scale. No separate `@types/bcryptjs` is needed — it ships its own types.
- `src/auth/config.ts` — `loadAuthConfig(env)` reads `JWT_SECRET` from the environment (throws `"JWT_SECRET is not set"` if unset — same never-hardcoded, fail-fast treatment as `loadGithubConfig`/`GITHUB_PERSONAL_ACCESS_TOKEN`) and `JWT_EXPIRES_IN` (defaults to `"7d"`).
- `src/auth/require-auth.ts` — `requireAuth`, a Fastify preHandler that calls `request.jwtVerify()` (via `@fastify/jwt`, reading the `token` cookie) and sets `request.user = { id: payload.sub }` on success, or replies 401 on failure. Applied per-route (`{ preHandler: requireAuth }`), not as a global hook, so every `GET` route stays public by default. Declares module augmentation onto `@fastify/jwt`'s own `FastifyJWT` interface (not `fastify` directly, which `@fastify/jwt` already augments with a conflicting `user` type) to type the signed payload (`{ sub: string }`) and `request.user` (`{ id: string }`).

**Wiring** (`src/index.ts`): `@fastify/cookie` and `@fastify/jwt` are registered before any routes, with `@fastify/jwt` configured with the loaded secret, `sign: { expiresIn }`, and `cookie: { cookieName: "token", signed: false }` so `requireAuth` can verify straight from the cookie with no `Authorization` header involved.

**Cookie**: name `token`, set by `routes/auth.ts`'s `setAuthCookie` on register/login — `httpOnly: true`, `sameSite: "lax"`, `secure: process.env.NODE_ENV === "production"` (plain HTTP is fine in dev, required in production), `path: "/"`, `maxAge` of 7 days matching the JWT's default expiry. Logout clears it via `reply.clearCookie("token", { path: "/" })`.

**Env vars**: `JWT_SECRET` (required, no default, checked at startup like `GITHUB_PERSONAL_ACCESS_TOKEN`) and `JWT_EXPIRES_IN` (optional, default `"7d"`).

## GitHub client (`src/github/client.ts`)

`GithubClient` is the interface (`createIssue`, `findLinkedPullRequest`); `RestGithubClient` is the real implementation, calling `api.github.com` with `fetch`. `loadGithubConfig(env)` reads `GITHUB_PERSONAL_ACCESS_TOKEN` (throws if unset) and `GITHUB_REPO` (defaults to `ViktorBeshentsevNIX/Teampulse`) from the environment — never hardcoded. Route tests (`src/routes/github.test.ts`) pass a fake object satisfying the `GithubClient` interface instead of hitting the network; `src/github/client.test.ts` covers `RestGithubClient` itself against a mocked global `fetch`.

## Repositories

- `src/repositories/task-repository.ts` — `TaskRepository` is the storage interface (`list(status?, priority?)`, `get`, `create`, `update`, `remove`, `linkGithubIssue`), all async — `list`'s two filters are independent and combinable. `create` defaults `status` to `"todo"` and `priority` to `"medium"` via `input.status ?? "todo"` / `input.priority ?? "medium"` (not a Zod `.default()` — see `.claude/docs/shared.md`). `InMemoryTaskRepository` — a `Map<string, Task>` keyed by `crypto.randomUUID()` — is a fast, DB-less test double used by `src/routes/tasks.test.ts` and `src/routes/github.test.ts`.
- `src/repositories/postgres-task-repository.ts` — `PostgresTaskRepository`, the production repository, built on `drizzle-orm` (`drizzle(pool)` from `drizzle-orm/node-postgres`) against `drizzle-schema.ts`'s table definitions — no raw SQL strings. `create`/`update`/`remove`/`linkGithubIssue` each run inside `db.transaction()`, writing the `tasks` row and a matching `task_events` row together. `remove` inserts the `'deleted'` event *before* the `DELETE FROM tasks` (the FK requires the parent row to still exist at insert time); `ON DELETE SET NULL` then detaches the event from the row being removed within the same transaction. `update`'s Drizzle `.set()` is built with only the input's defined keys spread in, so omitted fields simply aren't part of the `SET` clause (equivalent to the old `COALESCE($n, column)` raw-SQL pattern).
- `src/repositories/user-repository.ts` — split the same way `task-repository.ts`/`postgres-task-repository.ts` are: this file holds the `UserRepository` interface (`list()`, `get(id)`, `findByEmail(email)`, `create(input)`), the `AuthUser` type (`User & { passwordHash: string | null }` — the only shape that ever carries a password hash in memory), `DuplicateEmailError`, and `InMemoryUserRepository` (a `Map<string, AuthUser>`, the DB-less test double). Every method that returns a public `User` (`list`, `get`, `create`) strips `passwordHash` via a local `toPublicUser` mapper; only `findByEmail` (used exclusively by the login route) returns the full `AuthUser`.
- `src/repositories/postgres-user-repository.ts` — `PostgresUserRepository`, the production implementation (Drizzle, against `usersTable`), ordered by name in `list()`. `create()` catches a Postgres unique-violation on `users.email` and rethrows `DuplicateEmailError`; the check (`isUniqueViolation`) looks at both `error.code === "23505"` and `error.cause.code`, since drizzle-orm wraps the raw `pg` error in a `DrizzleQueryError` rather than throwing it directly.
- `src/repositories/note-repository.ts` — `NoteRepository` interface (`list(taskId?)`, `get`, `create`, `update`, `remove`), structural mirror of `TaskRepository`. `create` takes a `CreateNoteRepositoryInput` (`CreateNoteInput & { authorId: string }`) — a repository-level type distinct from the wire-level `CreateNoteInput` (where `authorId` is optional, since the route derives it from the authenticated user before calling the repository): every repository implementation always persists a concrete author, so the interface requires it explicitly rather than accepting `undefined`. `InMemoryNoteRepository` — a `Map<string, Note>` — is the DB-less test double used by `src/routes/notes.test.ts`. `update` only ever changes `body` (per `updateNoteSchema`).
- `src/repositories/postgres-note-repository.ts` — `PostgresNoteRepository`, Drizzle-backed against `notesTable` and `noteEventsTable`. `create`/`update`/`remove` each run inside `db.transaction()`, writing the `notes` row and a matching `note_events` row together — same shape as `postgres-task-repository.ts`'s transaction pattern above, including inserting the `'deleted'` event before the `DELETE FROM notes` so the FK's parent row still exists at insert time, with `ON DELETE SET NULL` then detaching it within the same transaction. `update` on a missing note returns `undefined` without writing any event (the early return happens before the event insert). A note deleted as a cascade side-effect of its task being deleted bypasses this repository entirely, so it produces no `'deleted'` `note_events` row — a pre-existing, accepted gap, not something this change fixes.

## Tests

- `src/repositories/task-repository.test.ts` — CRUD + status/priority filtering (independently and combined) + `linkGithubIssue` against `InMemoryTaskRepository` directly (no HTTP layer, no DB).
- `src/repositories/postgres-task-repository.test.ts` / `postgres-user-repository.test.ts` — integration tests against a real Postgres (`DATABASE_URL`, defaults to the docker-compose `postgres` service): CRUD + status/priority filtering, `linkGithubIssue` (tasks) and `create`/`get`/`findByEmail`/duplicate-email (users, including that the password hash is never exposed from `list`/`get`/`create`), plus assertions that each task mutation writes the right `task_events` row and that a deleted task's event row survives with `task_id = NULL`. Truncate `tasks`/`task_events`/`users` in `beforeEach` (not `afterEach`) so a non-empty table at suite start — e.g. real data from someone using the app against the same dev database — can't leak into the first test. **Requires `docker compose up -d postgres` (or a local Postgres matching `DATABASE_URL`) running first.** (This file was renamed from `user-repository.test.ts`, which now holds the fast in-memory unit tests described below.)

  These two files hit the same real database with table-wide, unscoped queries (no per-test row filtering) — `vitest.config.ts` sets `fileParallelism: false` so they never run concurrently against each other (same reasoning as `tools/mcp-teampulse/vitest.config.ts`). The same reasoning also applies *across* packages: `tools/mcp-teampulse`'s Postgres query tests hit the same database, which is why the root `test` script (`package.json`) passes `--workspace-concurrency=1` to `pnpm -r`, forcing every package's tests to run one at a time rather than in parallel.
- `src/repositories/user-repository.test.ts` — fast unit tests for `InMemoryUserRepository` (no DB): create/list/get without ever exposing `passwordHash`, `findByEmail` returning the full `AuthUser`, and `DuplicateEmailError` on a repeated email.
- `src/routes/tasks.test.ts` — exercises the routes through Fastify's `app.inject()` (no real socket, uses `InMemoryTaskRepository`, registers `@fastify/cookie`/`@fastify/jwt` with a test secret), covering the create/list/get-404/update/delete flow, one validation-error case, and 401-when-unauthenticated cases for `POST`/`PATCH`/`DELETE`. A helper signs a `token` cookie via `app.jwt.sign({ sub: "test-user" })` and passes it as `app.inject`'s `cookies` option to authenticate a request.
- `src/routes/users.test.ts` — `GET /users` against a fake `UserRepository`.
- `src/routes/github.test.ts` — issue-creation and PR-status routes against `InMemoryTaskRepository` and a fake `GithubClient` (no network); issue-creation is also covered for the 401-unauthenticated case, same cookie-signing pattern as `tasks.test.ts`.
- `src/github/client.test.ts` — `RestGithubClient` against a mocked global `fetch`; `loadGithubConfig`'s env-var defaulting and its throw when the token is missing.
- `src/repositories/note-repository.test.ts` — CRUD + `taskId` filtering (standalone vs. attached) against `InMemoryNoteRepository`.
- `src/repositories/postgres-note-repository.test.ts` — integration test against real Postgres: CRUD, `taskId` filtering, that deleting a task cascades to delete its notes, and assertions that each mutation writes the right `note_events` row — including that a deleted note's event row survives with `note_id = NULL`, and that a task-cascaded note deletion does *not* produce a `note_events` row (documenting that gap rather than fixing it). Truncates `notes`/`note_events`/`tasks`/`task_events`/`users` in `beforeEach`. Same Postgres/concurrency requirements as the task integration tests above.
- `src/routes/notes.test.ts` — `app.inject()` against `InMemoryNoteRepository`, covering create/list/taskId-filter/get-404/update/delete/validation-error, plus 401-when-unauthenticated cases and that a created note's `authorId` matches the authenticated user's id rather than anything in the request body.
- `src/auth/password.test.ts` — `hashPassword`/`verifyPassword` round-trip and rejection of a wrong password.
- `src/auth/config.test.ts` — `loadAuthConfig`'s `JWT_EXPIRES_IN` defaulting and its throw when `JWT_SECRET` is unset.
- `src/auth/require-auth.test.ts` — `requireAuth` setting `request.user` on a valid JWT and replying 401 on a missing/invalid one.
- `src/routes/auth.test.ts` — `app.inject()` against `InMemoryUserRepository`, covering register (success + cookie, short-password 400, duplicate-email 409), login (success + cookie, wrong-password 401, unknown-email 401 — same generic message as wrong-password), logout (204 + cookie cleared), and `/auth/me` (401 unauthenticated, 200 with the public `User` — no `passwordHash` — when authenticated).

Run with `pnpm --filter @teampulse/api test`.

## Seeding (`src/db/seed.ts`)

`pnpm --filter @teampulse/api seed` truncates and repopulates `users`/`tasks`/`task_events` with 5 users, ~30 tasks (varied status/priority/assignee), and matching events — useful for exercising the UI and the `tools/mcp-teampulse` queries with realistic data. All 5 seeded users share one demo password (`"password123"`), hashed once via `hashPassword` and stored as each user's `password_hash`, so they're real accounts that can log in through `POST /auth/login` — not just rows in a picker. The completion log (`Seeded 5 users and 30 tasks. Demo accounts can log in with password "password123".`) states the password so it doesn't need to be memorized separately. Requires `docker compose up -d postgres` first.
