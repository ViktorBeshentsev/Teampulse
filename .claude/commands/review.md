---
description: Review uncommitted changes against a fixed checklist (read-only, no edits)
allowed-tools: Bash(git status:*), Bash(git diff:*), Read, Grep, Glob
---

Review the repository's current uncommitted changes. This is a read-only analysis pass — you must not edit, create, or delete any files, and must not run any git command other than `git status` and `git diff`.

1. Gather the full set of uncommitted changes:
   - Run `git status --porcelain` to see staged, unstaged, and untracked files.
   - Run `git diff HEAD` to get the diff of all tracked changes (staged + unstaged).
   - `git diff` does not show untracked files — for each untracked file from `git status`, `Read` its contents directly so it's included in scope.
   - If there are no uncommitted changes at all (clean tree, nothing untracked), say so and stop. Do not produce a table.

2. Evaluate every changed/untracked file against this fixed checklist:
   1. **API contracts** — request/response shapes, route signatures, status codes, breaking changes to callers.
   2. **Error handling** — missing try/catch, swallowed errors, unhandled rejections, unchecked external calls.
   3. **Edge cases** — empty/null inputs, boundary values, concurrency, off-by-one, unhandled branches.
   4. **Presence of tests** — new or changed logic (routes, repository methods, hooks, components with real logic) without a corresponding `*.test.ts(x)` update, per this repo's testing rule.
   5. **Secret leaks** — API keys, tokens, credentials, connection strings, or other sensitive values introduced into the diff.

3. Output *only* a markdown table — no preamble, no summary text before or after it. Columns, in this exact order:

   | severity | file:line | issue | recommendation |
   |---|---|---|---|

   - `severity` is one of `blocked`, `major`, `minor`.
   - Sort rows with `blocked` first, then `major`, then `minor`.
   - Only include rows for actual findings — if a checklist item has no issues, it contributes no row.

4. Do not fix or edit anything. Your only output is the table (or the "no uncommitted changes" note from step 1).
