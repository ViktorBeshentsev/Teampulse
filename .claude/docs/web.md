# apps/web

Vite + React 18 + TypeScript, ESM, dev server via `vite` (`pnpm --filter @teampulse/web dev`), default port 5173 (Vite bumps to the next free port if taken). Also runnable via `docker compose up app` (root `Dockerfile.dev`/`docker-compose.yml`), which runs the same root `pnpm dev` inside a container alongside `apps/api`; `server.host: true` in `vite.config.ts` makes the dev server reachable from outside the container (and from other devices during native dev).

## Dev-time API access

`vite.config.ts` proxies `/health` and `/tasks` to `http://localhost:3001` (the `apps/api` dev server), so components fetch same-origin paths (`fetch("/tasks")`) with no CORS handling and no base-URL config. This proxy only exists in the Vite dev server — there's no production build/reverse-proxy setup yet.

## Data flow

- `src/api/tasks.ts` — thin `fetch` wrappers (`listTasks`, `createTask`, `updateTask`, `deleteTask`) returning typed `Task`/`Task[]`/`void` promises. This is the only place that talks to `fetch` directly.
- `src/hooks/useTasks.ts` — TanStack Query hooks built on top of `src/api/tasks.ts`:
  - `useTasks(status?, priority?)` — query, keyed `["tasks", status ?? "all", priority ?? "all"]`. Both filters are independent and combinable, passed straight through to `listTasks`, which builds the `?status=`/`?priority=` query string via `URLSearchParams`.
  - `useCreateTask` / `useUpdateTask` / `useDeleteTask` — mutations that invalidate the `["tasks"]` query key on success so the list refetches.
  - The `QueryClient` itself is constructed once in `src/main.tsx` and provided via `QueryClientProvider`.
- `src/hooks/useStatusFilter.ts` — wraps the `TaskStatus | "all"` filter value in `useState`, backed by `localStorage` (key `teampulse.statusFilter`). Reads and validates the stored value against `TASK_STATUSES` on mount (invalid/missing → `"all"`), and writes through on every change, so the selected filter survives a page reload. `App.tsx` uses this instead of a plain `useState` for `statusFilter`; the value/setter shape is unchanged, so `StatusFilter` and `useTasks` are unaffected.
- `src/hooks/usePriorityFilter.ts` — structural mirror of `useStatusFilter.ts`: `TaskPriority | "all"`, `localStorage` key `teampulse.priorityFilter`, validated against `TASK_PRIORITIES`.

## Components (`src/components/`)

- `StatusFilter.tsx` — pure, presentational: a `<select>` (reuses the `.status-select` class shared with `TaskList`'s per-row select) with an `"All statuses"` option plus one per `TaskStatus`, colored via `src/statusColors.ts` (the select's own background follows the selected option; `"all"` uses a neutral `#374151`). Calls `onChange` with the selected value. No data fetching, no persistence — that's `useStatusFilter`'s job.
- `PriorityFilter.tsx` — structural mirror of `StatusFilter.tsx` (a `<select>` with `.priority-select`), driven by `TASK_PRIORITIES`/`src/priorityColors.ts`.
- `TaskList.tsx` — renders `Task[]`, wires each row's status `<select>` to `useUpdateTask` and its Delete button to `useDeleteTask`. Shows the assignee (if set) next to the description, and a second `<select>` (same pattern as status) for priority.
- `CreateTaskModal.tsx` — controlled form (title required, description/assignee optional free-text, status and priority selects defaulting to `"todo"`/`"medium"`) that calls `useCreateTask`, closing itself (`onClose`) on success.
- `Modal.tsx` — generic backdrop/panel wrapper (click-outside and Escape both close it); `CreateTaskModal` is its only current consumer.

`App.tsx` owns the `statusFilter` (via `useStatusFilter`), `priorityFilter` (via `usePriorityFilter`), and `isModalOpen` state and composes the above; it also independently fetches `/health` on mount (not via React Query) to show the `API: <status>` line.

## Tests

- `src/components/StatusFilter.test.tsx` / `PriorityFilter.test.tsx` — renders and asserts the option list, that the `<select>`'s value reflects the current filter, and that selecting an option calls `onChange` with that value (via `@testing-library/user-event`'s `selectOptions`).
- `src/hooks/useStatusFilter.test.ts` / `usePriorityFilter.test.ts` — default/restore/invalid-fallback/persist-on-change, via `renderHook`/`act` from `@testing-library/react`.
- `src/test-setup.ts` — Vitest setup file: registers `@testing-library/jest-dom` matchers and an `afterEach(cleanup)` (needed because `test.globals` is off, so Testing Library's own auto-cleanup has nothing to hook into).

Environment is `jsdom` (configured in `vite.config.ts`'s `test` block — note the config file imports `defineConfig` from `vitest/config`, not `vite`, specifically so that block type-checks). Run with `pnpm --filter @teampulse/web test`.
