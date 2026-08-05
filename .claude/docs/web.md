# apps/web

Vite + React 18 + TypeScript, ESM, dev server via `vite` (`pnpm --filter @teampulse/web dev`), default port 5173 (Vite bumps to the next free port if taken). Also runnable via `docker compose up app` (root `Dockerfile.dev`/`docker-compose.yml`), which runs the same root `pnpm dev` inside a container alongside `apps/api`; `server.host: true` in `vite.config.ts` makes the dev server reachable from outside the container (and from other devices during native dev).

## Dev-time API access

`vite.config.ts` proxies `/health`, `/tasks`, `/users`, `/notes`, and `/auth` to `http://localhost:3001` (the `apps/api` dev server), so components fetch same-origin paths (`fetch("/tasks")`) with no CORS handling and no base-URL config. `credentials: "include"` on every auth-related fetch (see Auth below) makes sure the httpOnly `token` cookie `apps/api` sets round-trips through this proxy correctly. This proxy only exists in the Vite dev server — there's no production build/reverse-proxy setup yet.

## Styling (Tailwind)

Tailwind CSS v3 + PostCSS, wired the standard way for Vite:

- `tailwind.config.ts` — `content: ["./index.html", "./src/**/*.{ts,tsx}"]`; `theme.extend.colors` maps the product's 8-color brand palette onto semantic names: `primary`/`primary-light`/`primary-dark` (`#00a6eb`/`#81d0f4`/`#2a668e` — primary actions, links, the `in_progress`/`done` status accents), `danger`/`danger-light`/`danger-dark` (`#e60036`/`#ef958c`/`#951b3c` — destructive actions, `urgent`/`high` priority), `accent` (`#937c8a` — the `review` status, secondary chrome), `ink` (`#302a40` — sidebar background, headings), and `surface` (white — cards/panels). Tailwind's stock `slate` scale covers neutral canvas/borders, since the brand palette itself has no neutrals.
- `postcss.config.js` — `{ plugins: { tailwindcss: {}, autoprefixer: {} } }`.
- `src/index.css` — `@tailwind base/components/utilities` plus a thin `@layer base` reset (`html`/`body`/`#root` at full height; `body` gets `m-0 bg-slate-50 text-ink antialiased`). Replaces the retired `src/App.css` (deleted); `src/main.tsx` imports `index.css` instead.
- `src/statusColors.ts` / `src/priorityColors.ts` — export `STATUS_BADGE_CLASSES: Record<TaskStatus, string>` / `PRIORITY_BADGE_CLASSES: Record<TaskPriority, string>`, Tailwind class-name strings (background/text/border built from the palette above) rather than raw hex. Consumed by `BoardColumn`, `TaskCard`, `TaskDetailPanel`, and `CreateTaskModal` to render colored badges — no more inline `style={{ backgroundColor }}`.

## Routing (`src/main.tsx`, `src/App.tsx`, `src/routes/ProtectedRoute.tsx`)

`src/main.tsx` wraps `<App/>` in `react-router-dom`'s `<BrowserRouter>` (inside the existing `QueryClientProvider`). `src/App.tsx` is now a route table, not a page itself:

| Path | Element | Notes |
|---|---|---|
| `/login` | `Login` | Public. |
| `/register` | `Register` | Public. |
| `/` | `ProtectedRoute` → `AppShell` (`rightSlot={<TopBarUserMenu/>}`) → `BoardPage` | Requires auth. |
| `*` | `Navigate to="/"` | Any unknown path redirects to the board, which itself redirects to `/login` if unauthenticated. |

`src/routes/ProtectedRoute.tsx` reads `useCurrentUser()`: while loading, renders a full-page spinner; if there's no user, `<Navigate to="/login" replace state={{ from: location }} />` (preserving the attempted location so `Login`/`Register` can send the user back where they were headed); otherwise renders `<Outlet/>`.

## Auth (`src/api/auth.ts`, `src/hooks/useAuth.ts`, `src/pages/Login.tsx`/`Register.tsx`)

No React Context for auth state — the TanStack Query cache at key `["auth", "me"]` is the single source of truth, the same "cache key as source of truth" pattern `useTasks`/`useNotes` already use for server state.

- `src/api/auth.ts` — thin `fetch` wrappers, all with `credentials: "include"` so the httpOnly `token` cookie set by `apps/api` is sent/received: `register(input: RegisterInput)` and `login(input: LoginInput)` (both `POST`, return the `User`), `logout()` (`POST`, returns `void`), and `getCurrentUser()` (`GET /auth/me` — maps a `401` response to `null` instead of throwing, so "not logged in" is a normal value, not an error state).
- `src/hooks/useAuth.ts` — `useCurrentUser()` (query on `["auth", "me"]`, `retry: false`, 5-minute `staleTime`); `useLogin()` / `useRegister()` (mutations that call `queryClient.setQueryData(["auth","me"], user)` on success, writing straight into the cache rather than invalidating and refetching); `useLogout()` (mutation that sets the cache to `null` and then calls `queryClient.clear()` — purging every other cached query too, since nothing in the app partitions cached data per-user).
- `src/pages/Login.tsx` / `Register.tsx` — controlled forms; validate with `loginSchema`/`registerSchema.safeParse()` imported directly from `@teampulse/shared` before submitting, so the 8-character password rule is enforced identically on client and server from one schema. Show an error banner on either a client-side validation failure or a server rejection (409 duplicate email on register, 401 bad credentials on login). On success, navigate to `location.state.from.pathname` if the user was redirected here from a protected route, else to `/`. `Register` also checks the confirm-password field matches before running `registerSchema`.

## Jira-like shell (`src/components/layout/`)

- `Sidebar.tsx` — static dark (`bg-ink`) rail with the TeamPulse logo mark and a single "Board" nav link (the only page today).
- `TopBar.tsx` — `{ title, rightSlot? }`: renders `title` on the left, `rightSlot` on the right, falling back to a placeholder user icon if `rightSlot` is omitted.
- `AppShell.tsx` — composes `Sidebar` + `TopBar` (`title` defaults to `"Board"`) around a `<main>` rendering `children`; forwards `rightSlot` through to `TopBar`.
- `TopBarUserMenu.tsx` — the real current-user chrome: reads `useCurrentUser()` for an initials avatar + name, plus a logout button (`useLogout()`, navigates to `/login` on success). Renders nothing if there's no current user. Passed as `AppShell`'s `rightSlot` from `App.tsx`, inside `ProtectedRoute` — so it's never mounted while logged out.

## Kanban board (`src/pages/BoardPage.tsx` and friends)

- `src/pages/BoardPage.tsx` — the board's page-level component, rendered inside `AppShell`. Keeps `usePriorityFilter`/`PriorityFilter` as a cross-column filter (status is no longer filterable — see below), a "+ New task" button opening `CreateTaskModal`, `useTasks(undefined, priority)` for data, and owns `selectedTaskId` state so clicking a card opens `TaskDetailPanel` for that task.
- `src/components/KanbanBoard.tsx` — groups the filtered `Task[]` into one `BoardColumn` per `TaskStatus` (iterating `TASK_STATUSES`), laid out as a horizontally-scrolling row of columns. Also the drag-and-drop orchestrator: wraps the column row in `@dnd-kit/core`'s `<DndContext>` with a `PointerSensor` (`activationConstraint: { distance: 8 }`, so a plain click still opens a card without needing manual `stopPropagation`), tracks the dragged task's id in state to render a `<DragOverlay>` copy of `TaskCard` (`isOverlay` prop, `rotate-2 scale-105 shadow-lg` styling), and exports a pure `resolveDropStatus(event: DragEndEvent): { taskId, status } | null` helper — reads `active.id`/`active.data.current.status`/`over.id`, returns `null` for a no-op drop (dropped outside any column, onto its own current column, or onto an id that isn't a `TaskStatus`). `onDragEnd` calls it and, if non-null, `useUpdateTask().mutate({ id: taskId, input: { status } })`.
- `src/components/BoardColumn.tsx` — a column's header (status badge via `STATUS_BADGE_CLASSES`, task count) and its stacked `TaskCard`s; resolves each card's assignee name via `useUsers()`. Also a drop target: `useDroppable({ id: status })`, highlighting the column (`bg-primary-light/20` + `ring-2 ring-primary ring-inset` in place of the default `bg-slate-100`) while a dragged card is over it (`isOver`).
- `src/components/TaskCard.tsx` — a task's card: a drag handle (`GripVertical` icon, `aria-label="Drag task"`, `data-testid="drag-handle"`) next to the title, priority badge (`PRIORITY_BADGE_CLASSES`), assignee-initials avatar (or "Unassigned"), and a status `<select>` for click-to-move (wired to `useUpdateTask`, click `stopPropagation`'d so it doesn't also open the card) — the `<select>` remains the keyboard/screen-reader-accessible path, drag is the pointer/touch fast path, both call the same mutation. Draggable via `@dnd-kit/core`'s `useDraggable({ id: task.id, data: { status: task.status } })`; `{...listeners}{...attributes}` are spread only on the handle span, never the card body, so click-to-open/the select/the GitHub button are unaffected. `isDragging` dims the in-place card (`opacity-40`); an optional `isOverlay` prop (set only by `KanbanBoard`'s `<DragOverlay>`) adds the "lifted" look instead. Embeds `GithubIntegration`. Clicking anywhere else on the card calls `onOpen`.
- `src/components/GithubIntegration.tsx` — extracted out of the old `TaskList.tsx` into its own component, same behavior as before: a "Create issue" button (`useCreateGithubIssue`) when the task has no `githubIssueNumber`, or a link to the issue plus a color-coded PR-status badge (`usePrStatus`) once it does.

`TaskList.tsx`, `StatusFilter.tsx`, and `useStatusFilter.ts` (and their tests) are **deleted** — status is now expressed as the board's column layout rather than a filterable dropdown, making a separate board-wide status filter redundant. `PriorityFilter`/`usePriorityFilter` are unaffected and still work exactly as before (a cross-column filter, `localStorage`-backed).

## Ticket detail panel

- `src/components/SlideOver.tsx` — a right-hand slide-in panel: fixed backdrop + a panel pinned to the right edge, Escape-to-close and click-outside-to-close — the same interaction contract as `Modal.tsx`, but a distinct sibling component rather than a variant of it, since a full-height right-hand panel and a centered dialog are different enough layouts to not share one component.
- `src/components/TaskDetailPanel.tsx` — opened by clicking a `TaskCard`; renders inside a `SlideOver`: task title + close button, status/priority badges + assignee name, description, and embeds `NotesSection` for that task's comment feed.
- `src/components/Modal.tsx` — unchanged contract (centered backdrop dialog, Escape/click-outside close); now used only by `CreateTaskModal`, since `NotesSection` no longer wraps itself in a `Modal` (its container is `TaskDetailPanel`/`SlideOver` instead).
- `src/components/CreateTaskModal.tsx` — still a short centered form inside the pre-existing `Modal.tsx` (title, optional description, assignee picker via `useUsers()`, status/priority selects with a live badge preview), Tailwind-restyled.

## Notes (`src/components/NotesSection.tsx`)

Given a `taskId`, lists that task's notes (`useNotes(taskId)`) as an avatar+name+timestamp+Markdown comment feed (`react-markdown`, still no `dangerouslySetInnerHTML` — Markdown renders as React elements). Each note keeps inline Edit (`useUpdateNote`) and Delete (`useDeleteNote`). No longer wraps itself in a `Modal` — its container is now `TaskDetailPanel`. The manual Author `<select>` is gone entirely: the composer calls `useCurrentUser()` and shows "Commenting as {name}" instead, disables the textarea/submit button until a current user is loaded, and calls `useCreateNote` with just `{ taskId, body }` — no `authorId` is sent from the client at all. `apps/api`'s `POST /notes` derives the author from the authenticated session (`.claude/docs/api.md`), so the composer no longer needs (or trusts) one.

## Data flow

- `src/api/tasks.ts` — thin `fetch` wrappers (`listTasks`, `createTask`, `updateTask`, `deleteTask`) returning typed `Task`/`Task[]`/`void` promises.
- `src/api/users.ts` — `listUsers()`, a thin `fetch` wrapper around `GET /users`.
- `src/api/github.ts` — `createGithubIssue(taskId)` (`POST /tasks/:id/github-issue`, returns the updated `Task`) and `getGithubPrStatus(taskId)` (`GET /tasks/:id/github-pr`, returns a `PullRequestStatus | null`).
- `src/api/notes.ts` — `listNotes(taskId?)`, `createNote`, `updateNote`, `deleteNote` — same thin-`fetch` pattern as `src/api/tasks.ts`; `createNote`'s input no longer includes `authorId` (see Notes above).
- `src/api/auth.ts` — see Auth above. These four `src/api/*.ts` files plus `auth.ts` are the only places that talk to `fetch` directly.
- `src/hooks/useTasks.ts` — TanStack Query hooks built on top of `src/api/tasks.ts`:
  - `useTasks(status?, priority?)` — query, keyed `["tasks", status ?? "all", priority ?? "all"]`. Both filters are independent and combinable, passed straight through to `listTasks`, which builds the `?status=`/`?priority=` query string via `URLSearchParams`. `BoardPage` always passes `status` as `undefined` today (status is expressed via the Kanban columns, not a query param) but the hook still accepts one.
  - `useCreateTask` / `useDeleteTask` — mutations that invalidate the `["tasks"]` query key on success so the list refetches.
  - `useUpdateTask` — same `PATCH`-and-invalidate shape, plus an optimistic update: `onMutate` cancels in-flight `["tasks"]` queries, snapshots every cached `["tasks", ...]` query variant, and patches the matching task's fields directly into each cache entry so the UI (in particular a dropped Kanban card) reflects the change immediately instead of waiting on the round-trip; `onError` restores the snapshot; `onSettled` invalidates `["tasks"]` either way to reconcile with the server. Used by both `TaskCard`'s status `<select>` and `KanbanBoard`'s drag-and-drop.
  - The `QueryClient` itself is constructed once in `src/main.tsx` and provided via `QueryClientProvider`.
- `src/hooks/useUsers.ts` — `useUsers()`, a query keyed `["users"]` on top of `src/api/users.ts`. Backs the assignee picker in `CreateTaskModal` and the assignee-name lookups in `BoardColumn`/`TaskCard`/`BoardPage` (previously `TaskList`, now deleted).
- `src/hooks/useGithubIntegration.ts` — `useCreateGithubIssue()` (mutation, invalidates `["tasks"]` on success so the linked issue number/url show up) and `usePrStatus(taskId, enabled)` (query keyed `["github-pr", taskId]`, only runs when `enabled` — `TaskCard`/`GithubIntegration` passes `Boolean(task.githubIssueNumber)` so it never fires for an unlinked task).
- `src/hooks/useNotes.ts` — TanStack Query hooks built on top of `src/api/notes.ts`: `useNotes(taskId?)` (query keyed `["notes", taskId ?? "all"]`) and `useCreateNote`/`useUpdateNote`/`useDeleteNote` (mutations invalidating `["notes"]` on success). Structural mirror of `useTasks.ts`.
- `src/hooks/usePriorityFilter.ts` — wraps the `TaskPriority | "all"` filter value in `useState`, backed by `localStorage` (key `teampulse.priorityFilter`). Reads and validates the stored value against `TASK_PRIORITIES` on mount (invalid/missing → `"all"`), and writes through on every change, so the selected filter survives a page reload. `BoardPage` uses this the same way the old `App.tsx` did. (`useStatusFilter.ts`, its board-wide status equivalent, is deleted — see Kanban board above.)
- `src/hooks/useAuth.ts` — see Auth above.

The old `/health` status check that used to run in `App.tsx` (an independent `fetch` on mount showing `API: <status>` in the header) was dropped entirely when `App.tsx` became a route table — nothing in the new shell replaces it. This is a known gap, not an intentional replacement; there's currently no UI indicator of API health.

## Tests

- `src/App.test.tsx` — renders `App` inside a `MemoryRouter` with mocked `useCurrentUser`/`api/tasks`/`api/users`; covers the routing table itself: an unauthenticated visit to `/` redirects to `/login`, an authenticated visit to `/` renders the board, and unknown paths redirect.
- `src/routes/ProtectedRoute.test.tsx` — the loading-spinner/redirect-to-login/render-`Outlet` branches, with mocked `useCurrentUser`.
- `src/pages/Login.test.tsx` / `Register.test.tsx` — client-side validation errors (short password, mismatched confirm-password), successful submission calling `useLogin`/`useRegister` and navigating away, and a server-error banner on mutation failure.
- `src/api/auth.test.ts` — mocked-`fetch` pattern (same as `api/tasks.test.ts`): `register`/`login`/`logout` send `credentials: "include"`, and `getCurrentUser` maps a 401 to `null` instead of throwing.
- `src/hooks/useAuth.test.tsx` — `renderHook` against mocked `src/api/auth`: `useCurrentUser` resolving a user or `null`; `useLogin`/`useRegister` writing into the `["auth","me"]` cache on success; `useLogout` clearing that key and the rest of the query cache.
- `src/components/layout/Sidebar.test.tsx` / `TopBar.test.tsx` / `AppShell.test.tsx` — render/composition checks (title, rightSlot passthrough, that `AppShell` renders `Sidebar` + `TopBar` + children).
- `src/components/layout/TopBarUserMenu.test.tsx` — renders nothing without a current user; renders the name/initials and fires `useLogout` (then navigates) on click, with mocked `useAuth`.
- `src/pages/BoardPage.test.tsx` — mocks `useTasks`/`useUsers`; covers the priority filter, opening `CreateTaskModal`, and opening `TaskDetailPanel` for a clicked task.
- `src/components/KanbanBoard.test.tsx` / `BoardColumn.test.tsx` / `TaskCard.test.tsx` — column grouping by status, assignee-name rendering, the status `<select>` firing `useUpdateTask` without also triggering `onOpen`, priority-badge rendering, the drag handle rendering as a distinct element, and (in `KanbanBoard.test.tsx`) direct unit tests of the exported `resolveDropStatus` against hand-built `DragEndEvent` fixtures (valid cross-column drop, same-column no-op, dropped outside any target, dropped on an id that isn't a `TaskStatus`) — no pointer-gesture simulation is attempted, since jsdom can't do real layout/pointer-capture; `useDraggable`/`useDroppable` render fine in these tests without a `<DndContext>` ancestor (verified — no runtime error or warning), so none of the three test files wrap in one.
- `src/components/GithubIntegration.test.tsx` — the Create-issue button firing the mutation, the issue link replacing the button once linked, and the PR-status badge appearing when one is found (moved out of the old `TaskList.test.tsx`, same coverage).
- `src/components/SlideOver.test.tsx` — Escape/click-outside-close behavior, mirroring `Modal.test.tsx`.
- `src/components/TaskDetailPanel.test.tsx` — renders task header/badges/description and embeds `NotesSection` for the given `taskId`.
- `src/components/CreateTaskModal.test.tsx` — mocks `useUsers` to supply the assignee `<select>`'s options; asserts the selected `assigneeId` (not free text) is submitted.
- `src/components/Modal.test.tsx` — unchanged: backdrop/Escape close behavior.
- `src/components/PriorityFilter.test.tsx` — renders and asserts the option list, that the `<select>`'s value reflects the current filter, and that selecting an option calls `onChange` with that value (via `@testing-library/user-event`'s `selectOptions`).
- `src/hooks/usePriorityFilter.test.ts` — default/restore/invalid-fallback/persist-on-change, via `renderHook`/`act` from `@testing-library/react`.
- `src/hooks/useUsers.test.tsx` / `useGithubIntegration.test.tsx` / `useTasks.test.tsx` / `useNotes.test.tsx` — same `renderHook` + mocked-`src/api/*` pattern. `useTasks.test.tsx` additionally covers `useUpdateTask`'s optimistic update: seeding a `["tasks","all","all"]` cache entry, asserting it's patched synchronously (before the mocked `updateTask` promise resolves), and asserting a rollback to the original snapshot when that promise rejects.
- `src/api/tasks.test.ts` / `users.test.ts` / `github.test.ts` / `notes.test.ts` — mocked-`fetch` pattern per wrapper module.
- `src/components/NotesSection.test.tsx` — mocks `useUsers`/`useNotes`/`useCreateNote`/`useUpdateNote`/`useDeleteNote`/`useCurrentUser`; covers Markdown rendering of a note's body, the empty state, the "Commenting as {name}" composer being disabled without a current user and submitting `{ taskId, body }` (no `authorId`) with one, delete, and the edit-then-save flow.
- `src/test-setup.ts` — Vitest setup file: registers `@testing-library/jest-dom` matchers and an `afterEach(cleanup)` (needed because `test.globals` is off, so Testing Library's own auto-cleanup has nothing to hook into).

`TaskList.test.tsx`, `StatusFilter.test.tsx`, and `useStatusFilter.test.ts` are deleted along with the components/hook they covered.

Environment is `jsdom` (configured in `vite.config.ts`'s `test` block — note the config file imports `defineConfig` from `vitest/config`, not `vite`, specifically so that block type-checks). Run with `pnpm --filter @teampulse/web test`.
