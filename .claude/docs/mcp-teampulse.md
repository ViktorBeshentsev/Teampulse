# tools/mcp-teampulse

An MCP server (`@modelcontextprotocol/sdk`) exposing two read-only tools over the same Postgres tables `apps/api` writes to (`users`, `tasks`, `task_events`). Registered in root `.mcp.json` as `mcp-teampulse`, launched via `pnpm --filter @teampulse/mcp-teampulse exec tsx src/index.ts` over stdio, and requires `DATABASE_URL` in the root `.env` (`${DATABASE_URL}` expansion, same convention as the existing `postgres`/`github` MCP entries).

Runs standalone for local dev with `pnpm --filter @teampulse/mcp-teampulse dev` (`tsx watch`).

## Design: own DB layer, not an import of `apps/api`

`tools/mcp-teampulse` does not depend on `@teampulse/api`. It builds its own `pg.Pool` (`src/db/pool.ts`) and runs its own copy of the schema DDL defensively at startup (`src/db/schema.ts` — **kept in sync with `apps/api/src/db/schema.ts`**, since either package may be the first to connect to a fresh database). Reasons: `apps/api`'s `TaskRepository` is CRUD-shaped and doesn't fit either of this package's aggregate queries, `apps/api` is an app rather than a published library, and this package should work even if `apps/api` has never run. This mirrors this repo's existing `postgres` MCP server, which is also a fully independent process against the same database.

`tasks.priority`/`assignee_id`/`github_issue_number`/`github_issue_url` (all added after this package shipped) are instances of that sync requirement in practice: those columns — and the `users` table itself — exist in this copy of the schema even though this package's own queries only read `users`/`tasks.assignee_id` (not the `github_issue_*` columns) — the "keep in sync" comment covers the DDL regardless of whether a given column is used by this package's own queries yet. Same for the `notes` and `note_events` tables: both exist in this copy purely for parity with `apps/api/src/db/schema.ts`, even though no query or tool in this package reads either. The `workspaces`/`boards`/`board_columns` tables (added when `apps/api` introduced Jira-style workspaces — `.claude/docs/api.md`) follow the same pattern: mirrored here for connect-first safety, but this package's own queries deliberately don't touch them (see below) — `apps/api` alone owns seeding/backfilling them.

## Queries (`src/queries/`) — deliberately still workspace-unaware

- `workload.ts` — `getTeamWorkload(pool)`: `tasks LEFT JOIN users ON users.id = tasks.assignee_id`, `GROUP BY assignee_id, name, status`, reshaped into one entry per assignee (`assigneeId: string | null`, `assigneeName: string | null`, unassigned tasks grouped under `null`/`null`) with a `counts` object zero-filled for every `TaskStatus`.
- `stale-tasks.ts` — `findStaleTasks(pool, days)`: `tasks LEFT JOIN users` (for the assignee's name) `LEFT JOIN task_events`, selecting tasks whose most recent event is older than `days` ago, or that have zero events at all (`lastEventAt: null`).

Both queries still `GROUP BY`/read `tasks.status` — the legacy, fixed-enum column — rather than anything workspace/board/column-aware, and both aggregate **across every workspace**, not scoped to one. This was an explicit choice, not an oversight: once columns became per-board and dynamic (`.claude/docs/api.md`'s Database section), there's no more global `TaskStatus` to group by in the *new* model, and `apps/api` keeps `tasks.status` populated as a best-effort mirror of each task's column position specifically so these two queries don't need to change. A real per-workspace workload/stale-task view is a known gap for later, not solved here — these tools report on the whole database's legacy-status data regardless of which workspace a task actually belongs to.

## Tools (`src/index.ts`)

Both registered via `McpServer#registerTool` with a Zod `inputSchema`/`outputSchema` (raw `ZodRawShape`) and a `structuredContent` response, wrapped in a named key since MCP's output schema must describe an object:

- `get_team_workload` — no input. Output: `{ workload: { assigneeId: string | null, assigneeName: string | null, counts: Record<TaskStatus, number> }[] }`.
- `find_stale_tasks` — input `{ days: positive int }`. Output: `{ tasks: { id, title, status, assigneeId: string | null, assigneeName: string | null, lastEventAt: string | null }[] }`.

## Tests

`src/queries/workload.test.ts` and `src/queries/stale-tasks.test.ts` — integration tests against a real Postgres (`DATABASE_URL`, defaults to the docker-compose `postgres` service), truncating `tasks`/`task_events`/`users` between tests and inserting fixture rows directly via SQL. `vitest.config.ts` sets `fileParallelism: false` because both files run table-wide aggregate queries against the same live database with no per-test row scoping — running them concurrently would let one file's rows leak into the other's assertions. **Requires `docker compose up -d postgres` (or a local Postgres matching `DATABASE_URL`) running first.**

The same reasoning applies across packages: `apps/api`'s `postgres-task-repository.test.ts` hits the same database with the same kind of unscoped assertions, so the root `test` script pins `pnpm -r --workspace-concurrency=1` (see `.claude/docs/api.md`) so this package's tests never run at the same time as `apps/api`'s. Run this package alone with `pnpm --filter @teampulse/mcp-teampulse test`.
