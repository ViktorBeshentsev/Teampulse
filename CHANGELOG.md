# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- `/review` command for a read-only checklist review of uncommitted changes (API contracts, error handling, edge cases, presence of tests, secret leaks), output as a severity-sorted findings table.
- `/test-gen` command that generates Vitest tests for coverage gaps in a single module, or in batch across a package or the whole repo, without editing production code.
- `/changelog` command and `changelog` skill for evidence-first `CHANGELOG.md` maintenance from git diffs and log history.
- `@vitest/coverage-v8` and a `coverage` script in `apps/api`, `apps/web`, and `packages/shared`, plus new `apps/api/vitest.config.ts` and `packages/shared/vitest.config.ts` configuring `coverage.all`/`include`.
- Test suites for `App.tsx`, `src/api/tasks.ts`, `src/hooks/useTasks.ts`, `src/components/CreateTaskModal.tsx`, `src/components/Modal.tsx`, and `src/components/TaskList.tsx` in `apps/web`.
- Additional test cases in `apps/api/src/routes/tasks.test.ts` covering `GET /tasks/:id`, an invalid status-filter rejection, 404s on updating/deleting a missing task, an invalid update-payload rejection, and propagation of a non-validation error.
- Additional test case in `apps/web/src/components/StatusFilter.test.tsx` covering the "All" filter button.

### Changed

- `apps/web/vite.config.ts` test coverage config now sets `all: true` and explicit `include` globs so files never imported by a test are reported instead of being silently omitted.
- `.gitignore` now excludes generated `coverage` output.
