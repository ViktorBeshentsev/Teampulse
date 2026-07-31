---
description: Generate Vitest tests to close coverage gaps in a module (or the whole repo/a package in batch mode), without editing production code (usage: /test-gen [all|<package>|<module-name-or-file-path>])
argument-hint: [all|<package>|<module-name-or-file-path>]
allowed-tools: Read, Grep, Glob, Write, Edit, Bash(pnpm --filter *)
---

Improve test coverage for `$ARGUMENTS`. You may create or edit test files, but you must **never** edit a production module (or any other non-test file) — if a discovered issue looks like a real bug in the module rather than a bad test assumption, stop and report it instead of touching the module, then move on to the next file (in batch mode) or stop (in single-module mode).

## 1. Determine scope from `$ARGUMENTS`

- **Batch mode** if `$ARGUMENTS` is empty, `all`, `*`, or names a workspace package (`apps/web`, `apps/api`, `packages/shared`, or `@teampulse/web`, `@teampulse/api`, `@teampulse/shared`): the target is every source file in that package (or, for empty/`all`/`*`, all three packages).
- **Single-module mode** otherwise: `$ARGUMENTS` is a module name or file path.
  - If it looks like a path (contains `/` or ends in `.ts`/`.tsx`), resolve it directly relative to the repo root.
  - Otherwise treat it as a module name: search `apps/*/src` and `packages/*/src` (excluding `*.test.ts(x)`) for a filename matching it case-insensitively, ignoring hyphen/camelCase differences (e.g. `task-service` should be able to match `task-repository.ts`, `tasks.ts`, `useTasks.ts`, etc.).
  - If nothing matches, say so and stop — no further steps.
  - If more than one plausible match exists, list the candidates and ask which one instead of guessing.

## 2. Build the list of files to work on

- **Single-module mode**: the list is just the one resolved file. Note which workspace package owns it, to scope `pnpm --filter` commands.
- **Batch mode**: for each target package, run `pnpm --filter <package> coverage` and read Vitest's per-file coverage table. Add every source file (excluding `*.test.ts(x)` and non-source files) reporting less than 100% statements or branches to the work list, tagged with its owning package.
  - Show the user the full list (file → package → current %) before doing any writing.
  - If the list is large (more than ~15 files), say so explicitly and confirm you're proceeding through all of them rather than silently truncating — don't drop files without saying so.
  - If the list is empty (everything already at 100%), report that and stop.

## 3. Per-file workflow — repeat for each file in the list

1. **Baseline ("before") coverage**: for single-module mode, run `pnpm --filter <package> coverage` and read this file's line from the table (statements/branches/functions/lines % and uncovered line numbers). In batch mode, reuse the numbers already captured in step 2 as the "before" baseline — no need to re-run.
2. **Identify uncovered code**: read the file and cross-reference it against the uncovered lines/branches to see what logic (branches, error paths, edge cases) isn't currently exercised.
3. **Write tests, never production code**: add to, or create, a colocated `*.test.ts`/`*.test.tsx` file next to the module, following this repo's existing style (see `apps/api/src/repositories/task-repository.test.ts`, `packages/shared/src/schemas.test.ts`, `apps/web/src/hooks/useStatusFilter.test.ts` — plain `describe`/`it`/`expect`, React Testing Library for components). If a test file already exists, add new cases targeting the gaps rather than duplicating existing coverage.
4. **Run and validate**: run the affected test file. If a newly written test fails, show the failure reason. You may revise the test itself if it encoded a wrong assumption, but never change the production module to make a test pass. If a failure looks like a real bug rather than a bad test, leave that file's tests out and mark it "skipped — possible bug" in the final report instead of forcing something in.
5. **"After" coverage**: re-run `pnpm --filter <package> coverage` and capture this file's updated numbers.

## 4. Report

- **Single-module mode**: a concise before/after coverage comparison for the file (statements/branches/functions/lines, with deltas), the list of new test cases added, and which test file(s) were touched.
- **Batch mode**: one table across all processed files — `file | package | before % | after % | tests added | status` (status: done / skipped — possible bug / no gap found) — plus a one-line total (files improved, total statement-coverage delta across the batch). No production files should appear in the "touched" list in either mode.
