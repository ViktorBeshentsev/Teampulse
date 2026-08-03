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

`docker compose up app` runs the same `pnpm dev` inside a container (see `Dockerfile.dev`/`docker-compose.yml`) — an alternative to running it on the host, useful so you don't need Node/pnpm installed locally. Source is bind-mounted for hot reload; `docker compose up postgres` separately runs a local Postgres sandbox (used by the `postgres` MCP server, unrelated to `apps/api`'s storage).

`pnpm dev` and `pnpm test` both run via `pnpm -r [--parallel] run <script>`, which only invokes that script in workspace packages that define it. `packages/shared` has no `dev` script (it's not a running app), but all three packages have `test`.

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

pnpm workspace monorepo (`pnpm-workspace.yaml`: `apps/*`, `packages/*`):

- `apps/web` (`@teampulse/web`) — Vite + React 18 + TypeScript. A task board: `App.tsx` fetches `/health` on load (`API: <status>`) and renders a status-filterable task list backed by TanStack Query. See [`.claude/docs/web.md`](.claude/docs/web.md).
- `apps/api` (`@teampulse/api`) — Fastify + TypeScript. `GET /health`, plus full CRUD on `/tasks` (list/get/create/update/delete) backed by an in-memory repository, validated with Zod. See [`.claude/docs/api.md`](.claude/docs/api.md).
- `packages/shared` (`@teampulse/shared`) — `Task`/`TaskStatus` types and the Zod schemas the API validates against and the web app's mutations are typed with. See [`.claude/docs/shared.md`](.claude/docs/shared.md).

Root-level shared config: `tsconfig.base.json` (strict compiler options, extended by each package's own `tsconfig.json`) and `eslint.config.js` (single flat config for the whole repo — base TypeScript rules everywhere, React Hooks/Refresh rules scoped to `apps/web/**`).

## Architecture

- **Dev-time wiring**: `apps/web/vite.config.ts` proxies `/health` and `/tasks` to `http://localhost:3001`, so the browser talks to the Fastify API through the Vite dev server rather than via CORS. This only applies to `pnpm dev` / `vite`; there is no production build or reverse-proxy config yet.
- **Module system**: both apps use ESM (`"type": "module"`). `apps/api` runs directly via `tsx watch` (no separate compile step in dev); `apps/web` is bundled by Vite.
- **Storage**: `apps/api` has no database — `InMemoryTaskRepository` holds tasks in a `Map`, reset on every restart. No auth. Keep it that way unless a task explicitly calls for otherwise.
- **Shared types flow one way**: `packages/shared` schemas/types are the source of truth; `apps/api` validates against them and `apps/web` types its API calls and mutations against them. Don't duplicate a type or status list locally — extend `packages/shared` instead.
