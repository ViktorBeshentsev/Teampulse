# TeamPulse

An internal dashboard for an engineering team: a single place to see tasks, the notes attached to them, team activity in numbers, and the link to GitHub. Today it's a task board — create tasks, filter and update their status. See [`.claude/docs/product-spec.md`](.claude/docs/product-spec.md) for the full product vision and what's built vs. planned.

There's no authentication — it's designed around a small, trusted internal team.

## Tech stack

pnpm workspace monorepo:

- **`apps/web`** — Vite + React 18 + TypeScript
- **`apps/api`** — Fastify + TypeScript, backed by Postgres
- **`packages/shared`** — Zod schemas and types shared between web and api
- **`tools/mcp-teampulse`** — internal MCP server tooling (workload/staleness queries), not part of the product itself

## Prerequisites

- Node.js
- pnpm (pinned via `packageManager` in `package.json`, currently `9.15.9`)
- A reachable Postgres — `docker compose up -d postgres` (see below), or a local instance matching `DATABASE_URL`. Required for `apps/api` to start, in dev and for its tests.
- Docker, only if you'd rather run the stack in containers than install Node/pnpm locally
- A `GITHUB_PERSONAL_ACCESS_TOKEN` in `.env` with `repo` scope, and optionally `GITHUB_REPO` (`owner/repo`, defaults to `ViktorBeshentsevNIX/Teampulse`) — required for `apps/api` to start at all, since the Integrations module (`.claude/docs/api.md`) creates real GitHub issues via this token.

## Getting started

```bash
pnpm install
pnpm dev
```

This starts `apps/web` (http://localhost:5173) and `apps/api` (http://localhost:3001) together. The web dev server proxies `/health`, `/tasks`, `/users`, and `/notes` to the API, so the app just fetches same-origin paths.

To populate the database with demo data (5 users, ~30 tasks with varied statuses/priorities/assignees, and matching `task_events`):

```bash
pnpm --filter @teampulse/api seed
```

Alternatively, without installing Node/pnpm locally:

```bash
docker compose up app
```

This runs the same `pnpm dev` inside a container, with the same ports. `docker compose up postgres` starts the Postgres instance that backs `apps/api` itself (tasks + task history), as well as the `postgres` and `mcp-teampulse` MCP servers used in this repo.

## Scripts

Run from the repo root:

| Command | What it does |
| --- | --- |
| `pnpm install` | Install all workspace dependencies |
| `pnpm dev` | Run `apps/web` and `apps/api` in parallel |
| `pnpm lint` | Run ESLint across the whole repo |
| `pnpm test` | Run every package's test suite (Vitest) |

To work on a single package:

```bash
pnpm --filter @teampulse/web dev    # Vite only
pnpm --filter @teampulse/api dev    # Fastify only
pnpm --filter @teampulse/web test   # or @teampulse/api / @teampulse/shared
```

## Project structure

- [`apps/web`](.claude/docs/web.md) — the task board UI: components, hooks, and data-fetching layer
- [`apps/api`](.claude/docs/api.md) — REST API: routes, validation, Postgres-backed task repository
- [`packages/shared`](.claude/docs/shared.md) — `Task`/`TaskStatus` types and Zod schemas both apps build on
- [`tools/mcp-teampulse`](.claude/docs/mcp-teampulse.md) — MCP server exposing team-workload and stale-task queries

Each linked doc has the detailed module/route/component breakdown.

## Testing

Every package uses Vitest, with tests colocated next to the code they cover (`*.test.ts`/`*.test.tsx`). Run everything with `pnpm test`, or scope it to one package with `pnpm --filter <package> test`.
