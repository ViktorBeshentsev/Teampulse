# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

Run from the repo root (pnpm workspaces).

```bash
pnpm install       # install all workspace dependencies
pnpm dev           # run apps/web (Vite) and apps/api (Fastify) in parallel
pnpm lint          # run ESLint across the whole repo
pnpm test          # run every package's test script (Vitest)
```

`docker compose up app` runs the same `pnpm dev` inside a container (see `Dockerfile.dev`/`docker-compose.yml`) — an alternative to running it on the host, useful so you don't need Node/pnpm installed locally. Source is bind-mounted for hot reload. `docker compose up postgres` runs the Postgres instance that backs `apps/api` itself (tasks + task_events) as well as the `postgres` and `mcp-teampulse` MCP servers — it must be reachable (`docker compose up -d postgres`, or a local Postgres matching `DATABASE_URL`) for `apps/api` to start at all, in dev or in tests.

`pnpm dev` and `pnpm test` both run via `pnpm -r [--parallel] run <script>`, which only invokes that script in workspace packages that define it. `packages/shared` has no `dev` script (it's not a running app), but all four packages have `test`.

To work on a single package:

```bash
pnpm --filter @teampulse/web dev    # Vite only, http://localhost:5173
pnpm --filter @teampulse/api dev    # Fastify only, http://localhost:3001
pnpm --filter @teampulse/web test   # or @teampulse/api / @teampulse/shared
```

## Rules

Each rule lives in its own file under [`.claude/rules/`](.claude/rules/) and is imported here so it's always loaded:

- @.claude/rules/documentation.md
- @.claude/rules/testing.md
- @.claude/rules/commit-attribution.md
- @.claude/rules/git-permissions.md
- @.claude/rules/product-spec.md
- @.claude/rules/readme.md

## Repository structure

pnpm workspace monorepo (`pnpm-workspace.yaml`: `apps/*`, `packages/*`, `tools/*`):

- `apps/web` (`@teampulse/web`) — Vite + React 18 + TypeScript, Tailwind CSS, React Router. A Jira-style tool behind real login: `/login`/`/register` pages, then a sidebar (workspace switcher) + top-bar shell around a board-tab bar and a Kanban board whose columns are dynamic, per-board `board_columns` (not a fixed status enum), backed by TanStack Query. See [`.claude/docs/web.md`](.claude/docs/web.md).
- `apps/api` (`@teampulse/api`) — Fastify + TypeScript. `GET /health`, full CRUD on `/tasks` (columnId/workspaceId-scoped, server-generated ticket `key`s, optional story points), and CRUD on `/workspaces`, `/workspaces/:id/boards`, and `/boards/:id/columns` — all backed by Postgres repositories (`tasks`, `workspaces`, `boards`, `board_columns`, `task_events` tables), validated with Zod. See [`.claude/docs/api.md`](.claude/docs/api.md).
- `packages/shared` (`@teampulse/shared`) — `Task`/`Workspace`/`Board`/`BoardColumn` types and the Zod schemas the API validates against and the web app's mutations are typed with. See [`.claude/docs/shared.md`](.claude/docs/shared.md).
- `tools/mcp-teampulse` (`@teampulse/mcp-teampulse`) — MCP server exposing `get_team_workload` and `find_stale_tasks` over the same Postgres tables `apps/api` writes to (still keyed on the legacy `tasks.status` column, global across workspaces — see `.claude/docs/mcp-teampulse.md`). See [`.claude/docs/mcp-teampulse.md`](.claude/docs/mcp-teampulse.md).

Root-level shared config: `tsconfig.base.json` (strict compiler options, extended by each package's own `tsconfig.json`) and `eslint.config.js` (single flat config for the whole repo — base TypeScript rules everywhere, React Hooks/Refresh rules scoped to `apps/web/**`).

## Architecture

- **Dev-time wiring**: `apps/web/vite.config.ts` proxies `/health`, `/tasks`, `/users`, `/notes`, `/auth`, `/workspaces`, `/boards`, `/board-columns`, `/sprints`, `/invitations`, `/notifications`, and `/uploads` to `http://localhost:3001`, so the browser talks to the Fastify API through the Vite dev server rather than via CORS. This only applies to `pnpm dev` / `vite`; there is no production build or reverse-proxy config yet.
- **Module system**: both apps use ESM (`"type": "module"`). `apps/api` runs directly via `tsx watch` (no separate compile step in dev); `apps/web` is bundled by Vite.
- **Storage**: `apps/api` persists tasks/workspaces/boards/columns in Postgres via Drizzle-backed repositories (`pg`). Every task mutation also writes a row to `task_events` (`created`/`updated`/`deleted`), which `tools/mcp-teampulse`'s `find_stale_tasks` tool reads. A task's column is a reference to a board-scoped `board_columns` row, not a fixed status enum — `apps/api` also keeps a legacy `tasks.status` column populated (best-effort, derived from column position) purely for `tools/mcp-teampulse`'s benefit. Schema migration (idempotent `CREATE TABLE IF NOT EXISTS`) runs on every startup — see `apps/api/src/db/schema.ts`, kept in sync with `tools/mcp-teampulse/src/db/schema.ts` — and also seeds a "Default" workspace/"Main" board/4 columns and backfills pre-existing tasks into it the first time it runs. `InMemoryTaskRepository` (and the equivalent in-memory workspace/board/column repositories) still exist as fast, DB-less test doubles for route tests, not for production storage.
- **Auth**: real email+password accounts, backed by a JWT stored in an httpOnly cookie (`@fastify/jwt` + `@fastify/cookie`, no server-side session table). `requireAuth` (`apps/api/src/auth/require-auth.ts`) is applied per-route to every mutation — `POST`/`PATCH`/`DELETE /tasks`, `POST`/`PATCH`/`DELETE /notes`, `POST /tasks/:id/github-issue`, `POST`/`PATCH`/`DELETE /workspaces`, `/boards`, `/board-columns` — while all `GET`s stay public. See `.claude/docs/api.md`'s Auth section.
- **Shared types flow one way**: `packages/shared` schemas/types are the source of truth; `apps/api` validates against them and `apps/web` types its API calls and mutations against them. Don't duplicate a type or status list locally — extend `packages/shared` instead.
