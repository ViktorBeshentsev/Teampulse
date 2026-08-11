# TeamPulse

An internal dashboard for an engineering team: a single place to see tasks, the notes attached to them, team activity in numbers, and the link to GitHub. Today it's a Jira-style tool — register or log in, switch between workspaces (each with its own short ticket-key prefix, e.g. `TP-1`) and boards, move tasks across a board's user-configurable columns, filter/search/sort, estimate with story points, and open a ticket on its own shareable page to write a Markdown description (with image uploads) and comment on it using a WYSIWYG editor. A workspace's Analytics page (tasks by status/assignee, story points per sprint, average lead time — charted with Recharts) can be exported to Excel or PDF. See [`.claude/docs/product-spec.md`](.claude/docs/product-spec.md) for the full product vision and what's built vs. planned.

Real accounts, real login: registration and email+password sign-in are required to create, edit, or delete anything (reads stay open). See [`.claude/docs/api.md`](.claude/docs/api.md)'s Auth section for how sessions work.

## Tech stack

pnpm workspace monorepo:

- **`apps/web`** — Vite + React 18 + TypeScript, Tailwind CSS, React Router, Recharts (Analytics charts)
- **`apps/api`** — Fastify + TypeScript, backed by Postgres, JWT-in-a-cookie auth, exceljs + Puppeteer (Analytics export)
- **`packages/shared`** — Zod schemas and types shared between web and api
- **`tools/mcp-teampulse`** — internal MCP server tooling (workload/staleness queries), not part of the product itself

## Prerequisites

- Node.js
- pnpm (pinned via `packageManager` in `package.json`, currently `9.15.9`)
- A reachable Postgres — `docker compose up -d postgres` (see below), or a local instance matching `DATABASE_URL`. Required for `apps/api` to start, in dev and for its tests.
- Docker, only if you'd rather run the stack in containers than install Node/pnpm locally
- A `GITHUB_PERSONAL_ACCESS_TOKEN` in `.env` with `repo` scope, and optionally `GITHUB_REPO` (`owner/repo`, defaults to `ViktorBeshentsevNIX/Teampulse`) — required for `apps/api` to start at all, since the Integrations module (`.claude/docs/api.md`) creates real GitHub issues via this token.
- A `JWT_SECRET` in `.env` — required for `apps/api` to start at all (same treatment as `GITHUB_PERSONAL_ACCESS_TOKEN`: no default, never hardcoded). It signs the login session's JWT.
- Optionally, an `UPLOAD_DIR` in `.env` to change where `apps/api` stores images uploaded from the description/note editors (defaults to `apps/api/uploads/`, created automatically, gitignored).
- Optionally, a `WEB_APP_URL` in `.env` (defaults to `http://localhost:5173`) — the origin `apps/api`'s Analytics PDF export navigates a headless Chrome to; only needs changing outside local dev. The `puppeteer` dependency this feature adds downloads its own Chromium on `pnpm install` (a larger install) — running under Docker on an Apple Silicon host needs Debian's `chromium` package instead (no native `linux/arm64` Chrome-for-Testing build exists), which `Dockerfile.dev` already installs and points Puppeteer at via `PUPPETEER_SKIP_DOWNLOAD`/`PUPPETEER_EXECUTABLE_PATH` — worth revisiting if you change the dev container's base image.

## Getting started

```bash
pnpm install
pnpm dev
```

This starts `apps/web` (http://localhost:5173) and `apps/api` (http://localhost:3001) together. The web dev server proxies `/health`, `/tasks`, `/users`, `/notes`, `/auth`, `/workspaces`, `/boards`, `/board-columns`, `/sprints`, `/invitations`, `/notifications`, and `/uploads` to the API, so the app just fetches same-origin paths. Visiting the app redirects you to `/login`; use "Register" to create an account (password ≥ 8 characters), or log in with a seeded demo account after running the seed script below.

To populate the database with demo data (5 users, ~30 tasks with varied statuses/priorities/assignees, and matching `task_events`):

```bash
pnpm --filter @teampulse/api seed
```

Seeded users can log in with the password printed in the seed script's completion message (currently `password123`) — see [`.claude/docs/api.md`](.claude/docs/api.md)'s Seeding section.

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

- [`apps/web`](.claude/docs/web.md) — the Kanban board UI: routing/auth pages, components, hooks, and data-fetching layer
- [`apps/api`](.claude/docs/api.md) — REST API: routes, auth, validation, Postgres-backed repositories
- [`packages/shared`](.claude/docs/shared.md) — `Task`/`Workspace`/`Board`/`BoardColumn` types and Zod schemas both apps build on
- [`tools/mcp-teampulse`](.claude/docs/mcp-teampulse.md) — MCP server exposing team-workload and stale-task queries

Each linked doc has the detailed module/route/component breakdown.

## Testing

Every package uses Vitest, with tests colocated next to the code they cover (`*.test.ts`/`*.test.tsx`). Run everything with `pnpm test`, or scope it to one package with `pnpm --filter <package> test`.
