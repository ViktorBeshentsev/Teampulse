# packages/shared

`@teampulse/shared` — types and Zod schemas shared between `apps/web` and `apps/api`. Linked into both via the `workspace:*` protocol; no build step (both consumers import the `.ts` sources directly through their bundler/loader).

## `src/types.ts`

- `TASK_STATUSES` — the canonical status tuple: `["todo", "in_progress", "review", "done"]`. This is the single source of truth for valid statuses; both `schemas.ts` and the UI (`StatusFilter`, `TaskList`) iterate this array rather than hardcoding the list.
- `TaskStatus` — derived from `TASK_STATUSES`.
- `TASK_PRIORITIES` — the canonical priority tuple: `["low", "medium", "high", "urgent"]`. Same role as `TASK_STATUSES`: single source of truth, iterated by `schemas.ts` and the UI (`PriorityFilter`, `TaskList`, `CreateTaskModal`) rather than hardcoded.
- `TaskPriority` — derived from `TASK_PRIORITIES`.
- `Task` — the full task shape returned by the API (`id`, `title`, `description?`, `assignee?`, `status`, `priority`, `createdAt`, `updatedAt`). `assignee` is a free-text string — there's no fixed user roster in the codebase; an absent/`undefined` assignee is "unassigned". `priority` is required on `Task` (like `status`) — it always has a value once defaulted, at repository-create time (see `.claude/docs/api.md`), not via a Zod default.

## `src/schemas.ts`

Zod schemas used by `apps/api`'s route handlers to validate request input:

- `taskStatusSchema` — `z.enum(TASK_STATUSES)`.
- `taskPrioritySchema` — `z.enum(TASK_PRIORITIES)`.
- `createTaskSchema` — `{ title: non-empty string, description?: non-empty string, assignee?: non-empty string, status?, priority? }`. Neither `status` nor `priority` carries a Zod `.default()` — "todo"/"medium" defaults are applied at the repository layer, not the schema layer.
- `updateTaskSchema` — all fields optional, but `.refine`d to reject an empty object (at least one field must be present).
- `CreateTaskInput` / `UpdateTaskInput` — inferred from the two schemas above; these are the types `apps/web`'s `src/api/tasks.ts` and `apps/api`'s repository use for input, so schema and type stay in sync automatically.

## `src/index.ts`

Barrel: `export * from "./types.js"` and `export * from "./schemas.js"`. Add new modules here as they're introduced rather than having consumers import from deep paths.

## Tests

`src/schemas.test.ts` covers the validation rules above directly (valid/invalid `createTaskSchema` and `updateTaskSchema` input, valid/invalid `taskStatusSchema` values). Run with `pnpm --filter @teampulse/shared test`.
