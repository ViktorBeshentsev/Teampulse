---
name: changelog
description: Evidence-first workflow that inspects git (uncommitted working tree, staged-only, or a committed range/tag) and updates the root CHANGELOG.md, grouping entries into Added/Changed/Fixed/Removed/Security. Normally reached via the /changelog command, which passes it a git scope.
user-invocable: false
allowed-tools: Bash(git status:*), Bash(git diff:*), Bash(git log:*), Bash(git show:*), Bash(git rev-parse:*), Read, Write, Edit, Grep, Glob
---

Maintain the root `CHANGELOG.md` from real git evidence only. `args` is the requested scope. Never write an entry for anything you can't point to in the evidence gathered in step 2 — not a plan file, not a TODO, not something you remember attempting but that didn't actually land in the diff.

## 1. Resolve scope from `args`

- Empty/omitted → **uncommitted scope** (the whole working tree: staged + unstaged + untracked).
- Literal `staged` → **staged-only scope**.
- Anything else → a git rev, range (`A..B`), or tag → **committed scope**. Verify it first (`git rev-parse --verify <ref>` for a single ref, or a trial `git log <range>` for a range/tag pair). If it doesn't resolve, say so and stop — don't guess at what the user meant.

## 2. Gather evidence — the only source of truth

- **Uncommitted scope**: `git status --porcelain` for the full file list, `git diff HEAD` for tracked changes. For each untracked file that isn't an obvious generated artifact (lockfiles, `dist/`, `coverage/`, build output), `Read` it directly — `git diff` won't show its content.
- **Staged-only scope**: `git status --porcelain` filtered to staged entries, `git diff --cached`.
- **Committed scope**: `git log -p <range>` for full patches (or `git show <ref>` for a single commit), including the commit subject and body — the body is your primary source for "why" a change was made.

## 3. Evidence-first rule

- Every entry must describe something visibly present in what you gathered in step 2. If you can't point to the specific hunk or commit backing a claim, don't write it.
- Never treat a plan file (anything under `~/.claude/plans/`), a TODO/FIXME comment about future work, or prior conversation/task context as evidence of a change — only the actual diff/commit content counts.
- A file listed as changed but netting to a no-op diff, or a hunk that looks like a partially-applied or reverted edit, does not get an entry.
- If nothing in scope qualifies, say so plainly and make no edit to `CHANGELOG.md`.

## 4. Classify

Sort each real change into exactly one of:

- **Added** — new file, feature, route, exported function/component, dependency added for new capability.
- **Changed** — modified behavior, config, or an existing dependency's version.
- **Fixed** — a bug fix.
- **Removed** — deleted file, feature, export, or dependency.
- **Security** — anything touching auth, secret handling, or input-validation hardening.

A single diff can span more than one category (e.g. a PR that adds a route and fixes an unrelated bug) — split it into separate entries rather than forcing one label.

## 5. State what and why

For each entry, state what changed plainly, then why if the evidence actually shows a reason:

- Committed scope: pull "why" from the commit message body.
- Uncommitted scope: pull "why" only from context directly visible in the diff itself (e.g. a code comment explaining the change, a test name that states the scenario being fixed).
- If no rationale is evidenced anywhere, state the "what" alone — do not invent a plausible-sounding reason.

## 6. Write to root `CHANGELOG.md`

Follow Keep a Changelog format:

- If the file doesn't exist, create it with:
  ```
  # Changelog

  All notable changes to this project will be documented in this file.

  The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

  ## [Unreleased]
  ```
- Uncommitted or staged-only scope → entries go under `## [Unreleased]`.
- Committed range/tag scope → if the range corresponds to an actual tagged release, use a heading for that version; otherwise still use `## [Unreleased]`.
- Within the target section, append bullets under the matching `### Added` / `### Changed` / `### Fixed` / `### Removed` / `### Security` subheading, creating the subheading (in that order) if it isn't already present in that section. Skip a bullet if one already describes the same change — don't duplicate.

## 7. Report

State concisely what was written to `CHANGELOG.md` (or that nothing in scope qualified for an entry, in which case the file is left untouched).
