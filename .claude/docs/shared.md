# packages/shared

`@teampulse/shared` — types and Zod schemas shared between `apps/web` and `apps/api`. Linked into both via the `workspace:*` protocol; no build step (both consumers import the `.ts` sources directly through their bundler/loader).

## `src/types.ts`

- `TASK_STATUSES` — the canonical status tuple: `["todo", "in_progress", "review", "done"]`. This is the single source of truth for valid statuses; both `schemas.ts` and the UI (`apps/web`'s `KanbanBoard`, one column per status) iterate this array rather than hardcoding the list.
- `TaskStatus` — derived from `TASK_STATUSES`.
- `TASK_PRIORITIES` — the canonical priority tuple: `["low", "medium", "high", "urgent"]`. Same role as `TASK_STATUSES`: single source of truth, iterated by `schemas.ts` and the UI (`PriorityFilter`, `TaskCard`, `CreateTaskModal`) rather than hardcoded.
- `TaskPriority` — derived from `TASK_PRIORITIES`.
- `Task` — the full task shape returned by the API (`id`, `title`, `description?`, `assigneeId?`, `status`, `priority`, `githubIssueNumber?`, `githubIssueUrl?`, `createdAt`, `updatedAt`). `assigneeId` references a row in the `users` table (see `.claude/docs/api.md`) — an absent/`undefined` assignee is "unassigned". `priority` is required on `Task` (like `status`) — it always has a value once defaulted, at repository-create time, not via a Zod default. `githubIssueNumber`/`githubIssueUrl` are output-only — set by the API when a task is linked to a GitHub issue (`.claude/docs/api.md`'s Integrations routes), never accepted as input.
- `User` — `{ id, name, email }`, the public shape of an account (registered via `POST /auth/register` or seeded — see `.claude/docs/api.md`) that tasks can be assigned to and notes can be authored by. Deliberately password-free — the `password_hash` column and the internal `AuthUser` type that carries it never flow through this shared package (`.claude/docs/api.md`'s Repositories section).
- `Note` — `{ id, taskId?, authorId, body, createdAt, updatedAt }`. `taskId` is optional — a note can be attached to a task or stand alone. `body` is Markdown text, rendered (not parsed) by `apps/web`.

## `src/schemas.ts`

Zod schemas used by `apps/api`'s route handlers to validate request input:

- `taskStatusSchema` — `z.enum(TASK_STATUSES)`.
- `taskPrioritySchema` — `z.enum(TASK_PRIORITIES)`.
- `createTaskSchema` — `{ title: non-empty string, description?: non-empty string, assigneeId?: uuid, status?, priority? }`. Neither `status` nor `priority` carries a Zod `.default()` — "todo"/"medium" defaults are applied at the repository layer, not the schema layer.
- `updateTaskSchema` — all fields optional, but `.refine`d to reject an empty object (at least one field must be present).
- `CreateTaskInput` / `UpdateTaskInput` — inferred from the two schemas above; these are the types `apps/web`'s `src/api/tasks.ts` and `apps/api`'s repository use for input, so schema and type stay in sync automatically.
- `userSchema` — `{ id: uuid, name: non-empty string, email: valid email }`, validated by `apps/api`'s `GET /users` route.
- `createNoteSchema` — `{ taskId?: uuid, authorId?: uuid, body: non-empty string }`. `taskId` is optional (standalone notes). `authorId` is also optional — a client may omit it entirely; `apps/api`'s `POST /notes` handler derives it from the authenticated user (`request.user.id`) once auth exists, never trusting a client-supplied value. The wire-level type stays optional so a route can validate the body before layering the authenticated id on top; repositories still require a concrete `authorId` via a repository-level type (`CreateNoteRepositoryInput`, see `.claude/docs/api.md`).
- `updateNoteSchema` — `{ body: non-empty string }` — only the body can be edited after creation; `taskId`/`authorId` don't move.
- `CreateNoteInput` / `UpdateNoteInput` — inferred from the two schemas above, used the same way `CreateTaskInput`/`UpdateTaskInput` are.
- `registerSchema` — `{ name: non-empty string, email: valid email, password: min(8) }`, validated by `POST /auth/register`.
- `loginSchema` — `{ email: valid email, password: min(1) }`, validated by `POST /auth/login` (no minimum-length check here — that's registration's job; login just needs a non-empty string to compare against the stored hash).
- `RegisterInput` / `LoginInput` — inferred from the two schemas above. `apps/web`'s `Login.tsx`/`Register.tsx` call `loginSchema.safeParse()`/`registerSchema.safeParse()` directly (imported straight from `@teampulse/shared`) for client-side validation, so the 8-character password rule is enforced from one source on both the client and the server rather than duplicated.

## `src/index.ts`

Barrel: `export * from "./types.js"` and `export * from "./schemas.js"`. Add new modules here as they're introduced rather than having consumers import from deep paths.

## Tests

`src/schemas.test.ts` covers the validation rules above directly (valid/invalid `createTaskSchema` and `updateTaskSchema` input, valid/invalid `taskStatusSchema` values, `assigneeId` uuid validation) plus `createNoteSchema`/`updateNoteSchema` (standalone vs. task-attached notes, `authorId` omitted vs. non-uuid, empty `body`) and `registerSchema`/`loginSchema` (valid input, password-too-short on registration, invalid email, empty password on login). Run with `pnpm --filter @teampulse/shared test`.
