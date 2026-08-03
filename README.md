# TeamPulse

An internal dashboard for an engineering team: a single place to see tasks, the notes attached to them, team activity in numbers, and the link to GitHub. Today it's a task board — create tasks, filter and update their status. See [`.claude/docs/product-spec.md`](.claude/docs/product-spec.md) for the full product vision and what's built vs. planned.

There's no authentication — it's designed around a small, trusted internal team.

## Tech stack

pnpm workspace monorepo:

- **`apps/web`** — Vite + React 18 + TypeScript
- **`apps/api`** — Fastify + TypeScript
- **`packages/shared`** — Zod schemas and types shared between web and api

## Prerequisites

- Node.js
- pnpm (pinned via `packageManager` in `package.json`, currently `9.15.9`)
- Docker, only if you'd rather run the stack in containers than install Node/pnpm locally

## Getting started

```bash
pnpm install
pnpm dev
```

This starts `apps/web` (http://localhost:5173) and `apps/api` (http://localhost:3001) together. The web dev server proxies `/health` and `/tasks` to the API, so the app just fetches same-origin paths.

Alternatively, without installing Node/pnpm locally:

```bash
docker compose up app
```

This runs the same `pnpm dev` inside a container, with the same ports. `docker compose up postgres` separately starts a local Postgres instance (used for MCP tooling in this repo — unrelated to the API, which has no database of its own).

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
- [`apps/api`](.claude/docs/api.md) — REST API: routes, validation, in-memory task repository
- [`packages/shared`](.claude/docs/shared.md) — `Task`/`TaskStatus` types and Zod schemas both apps build on

Each linked doc has the detailed module/route/component breakdown.

## Testing

Every package uses Vitest, with tests colocated next to the code they cover (`*.test.ts`/`*.test.tsx`). Run everything with `pnpm test`, or scope it to one package with `pnpm --filter <package> test`.
