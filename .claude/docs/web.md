# apps/web

Vite + React 18 + TypeScript, ESM, dev server via `vite` (`pnpm --filter @teampulse/web dev`), default port 5173 (Vite bumps to the next free port if taken). Also runnable via `docker compose up app` (root `Dockerfile.dev`/`docker-compose.yml`), which runs the same root `pnpm dev` inside a container alongside `apps/api`; `server.host: true` in `vite.config.ts` makes the dev server reachable from outside the container (and from other devices during native dev).

## Dev-time API access

`vite.config.ts` proxies `/health`, `/tasks`, `/users`, and `/notes` to `http://localhost:3001` (the `apps/api` dev server), so components fetch same-origin paths (`fetch("/tasks")`) with no CORS handling and no base-URL config. This proxy only exists in the Vite dev server — there's no production build/reverse-proxy setup yet.

## Data flow

- `src/api/tasks.ts` — thin `fetch` wrappers (`listTasks`, `createTask`, `updateTask`, `deleteTask`) returning typed `Task`/`Task[]`/`void` promises.
- `src/api/users.ts` — `listUsers()`, a thin `fetch` wrapper around `GET /users`.
- `src/api/github.ts` — `createGithubIssue(taskId)` (`POST /tasks/:id/github-issue`, returns the updated `Task`) and `getGithubPrStatus(taskId)` (`GET /tasks/:id/github-pr`, returns a `PullRequestStatus | null`). These three `src/api/*.ts` files are the only places that talk to `fetch` directly.
- `src/hooks/useTasks.ts` — TanStack Query hooks built on top of `src/api/tasks.ts`:
  - `useTasks(status?, priority?)` — query, keyed `["tasks", status ?? "all", priority ?? "all"]`. Both filters are independent and combinable, passed straight through to `listTasks`, which builds the `?status=`/`?priority=` query string via `URLSearchParams`.
  - `useCreateTask` / `useUpdateTask` / `useDeleteTask` — mutations that invalidate the `["tasks"]` query key on success so the list refetches.
  - The `QueryClient` itself is constructed once in `src/main.tsx` and provided via `QueryClientProvider`.
- `src/hooks/useUsers.ts` — `useUsers()`, a query keyed `["users"]` on top of `src/api/users.ts`. Backs the assignee picker in `CreateTaskModal` and the assignee-name lookup in `TaskList`.
- `src/hooks/useGithubIntegration.ts` — `useCreateGithubIssue()` (mutation, invalidates `["tasks"]` on success so the linked issue number/url show up) and `usePrStatus(taskId, enabled)` (query keyed `["github-pr", taskId]`, only runs when `enabled` — `TaskList` passes `Boolean(task.githubIssueNumber)` so it never fires for an unlinked task).
- `src/api/notes.ts` — `listNotes(taskId?)`, `createNote`, `updateNote`, `deleteNote` — same thin-`fetch` pattern as `src/api/tasks.ts`.
- `src/hooks/useNotes.ts` — TanStack Query hooks built on top of `src/api/notes.ts`: `useNotes(taskId?)` (query keyed `["notes", taskId ?? "all"]`) and `useCreateNote`/`useUpdateNote`/`useDeleteNote` (mutations invalidating `["notes"]` on success). Structural mirror of `useTasks.ts`.
- `src/hooks/useStatusFilter.ts` — wraps the `TaskStatus | "all"` filter value in `useState`, backed by `localStorage` (key `teampulse.statusFilter`). Reads and validates the stored value against `TASK_STATUSES` on mount (invalid/missing → `"all"`), and writes through on every change, so the selected filter survives a page reload. `App.tsx` uses this instead of a plain `useState` for `statusFilter`; the value/setter shape is unchanged, so `StatusFilter` and `useTasks` are unaffected.
- `src/hooks/usePriorityFilter.ts` — structural mirror of `useStatusFilter.ts`: `TaskPriority | "all"`, `localStorage` key `teampulse.priorityFilter`, validated against `TASK_PRIORITIES`.

## Components (`src/components/`)

- `StatusFilter.tsx` — pure, presentational: a `<select>` (reuses the `.status-select` class shared with `TaskList`'s per-row select) with an `"All statuses"` option plus one per `TaskStatus`, colored via `src/statusColors.ts` (the select's own background follows the selected option; `"all"` uses a neutral `#374151`). Calls `onChange` with the selected value. No data fetching, no persistence — that's `useStatusFilter`'s job.
- `PriorityFilter.tsx` — structural mirror of `StatusFilter.tsx` (a `<select>` with `.priority-select`), driven by `TASK_PRIORITIES`/`src/priorityColors.ts`.
- `TaskList.tsx` — renders `Task[]`, wires each row's status `<select>` to `useUpdateTask` and its Delete button to `useDeleteTask`. Shows the assignee's name (if `assigneeId` is set, resolved via `useUsers()`) next to the description, and a second `<select>` (same pattern as status) for priority. Each row also renders the module-local `GithubIntegration` sub-component: a "Create issue" button (wired to `useCreateGithubIssue`) when the task has no `githubIssueNumber`, or a link to the issue plus a color-coded PR-status badge (`.pr-status-open`/`.pr-status-merged`/`.pr-status-closed`, from `usePrStatus`) once it does.
- `CreateTaskModal.tsx` — controlled form (title required; description optional free-text; assignee is a `<select>` populated from `useUsers()`, submitting `assigneeId`, defaulting to "Unassigned"; status and priority selects defaulting to `"todo"`/`"medium"`) that calls `useCreateTask`, closing itself (`onClose`) on success.
- `Modal.tsx` — generic backdrop/panel wrapper (click-outside and Escape both close it); `CreateTaskModal` and `NotesSection` are its consumers.
- `NotesSection.tsx` — given a `taskId`, opens in a `Modal` and lists that task's notes (`useNotes(taskId)`), each note's `body` rendered as Markdown via `react-markdown` (no `dangerouslySetInnerHTML` — Markdown is rendered as React elements, not raw HTML). Each note has inline Edit (toggles to a `<textarea>`, saves via `useUpdateNote`) and Delete (`useDeleteNote`) actions. A form at the bottom creates a new note: an Author `<select>` populated from `useUsers()` (there's no logged-in-user concept in this app, so the author is picked explicitly, same as the assignee picker in `CreateTaskModal`) plus a Markdown `<textarea>`, submitting via `useCreateNote` with the note's `taskId` fixed to the section's `taskId`. `TaskList` renders a "Notes" button per row that opens this component for that row's task.

`App.tsx` owns the `statusFilter` (via `useStatusFilter`), `priorityFilter` (via `usePriorityFilter`), and `isModalOpen` state and composes the above; it also independently fetches `/health` on mount (not via React Query) to show the `API: <status>` line.

## Tests

- `src/components/StatusFilter.test.tsx` / `PriorityFilter.test.tsx` — renders and asserts the option list, that the `<select>`'s value reflects the current filter, and that selecting an option calls `onChange` with that value (via `@testing-library/user-event`'s `selectOptions`).
- `src/components/TaskList.test.tsx` — mocks `useUsers`/`useCreateGithubIssue`/`usePrStatus` alongside `useUpdateTask`/`useDeleteTask`; covers assignee-name rendering, the Create-issue button firing the mutation, the issue link replacing the button once linked, and the PR-status badge appearing when one is found.
- `src/components/CreateTaskModal.test.tsx` — mocks `useUsers` to supply the assignee `<select>`'s options; asserts the selected `assigneeId` (not free text) is submitted.
- `src/hooks/useStatusFilter.test.ts` / `usePriorityFilter.test.ts` — default/restore/invalid-fallback/persist-on-change, via `renderHook`/`act` from `@testing-library/react`.
- `src/hooks/useUsers.test.tsx` / `useGithubIntegration.test.tsx` / `useNotes.test.tsx` — same `renderHook` + mocked-`src/api/*` pattern as `useTasks.test.tsx`.
- `src/api/notes.test.ts` — same mocked-`fetch` pattern as `src/api/tasks.test.ts`.
- `src/components/NotesSection.test.tsx` — mocks `useUsers`/`useNotes`/`useCreateNote`/`useUpdateNote`/`useDeleteNote`; covers Markdown rendering of a note's body, the empty state, submitting a new note with the selected author (and that it's blocked without one), delete, and the edit-then-save flow.
- `src/components/TaskList.test.tsx` also covers that clicking a row's "Notes" button opens `NotesSection` for that task.
- `src/test-setup.ts` — Vitest setup file: registers `@testing-library/jest-dom` matchers and an `afterEach(cleanup)` (needed because `test.globals` is off, so Testing Library's own auto-cleanup has nothing to hook into).

Environment is `jsdom` (configured in `vite.config.ts`'s `test` block — note the config file imports `defineConfig` from `vitest/config`, not `vite`, specifically so that block type-checks). Run with `pnpm --filter @teampulse/web test`.
