---
description: Update root CHANGELOG.md from git evidence for the requested scope (usage: /changelog [staged|git-range|git-tag])
argument-hint: [staged|git-range|git-tag]
allowed-tools: Bash(git status:*), Bash(git diff:*), Bash(git log:*), Bash(git show:*), Bash(git rev-parse:*), Read, Write, Edit, Grep, Glob, Skill
---

`$ARGUMENTS` is the requested git scope for this changelog update:

- Empty → the current uncommitted working tree (staged + unstaged + untracked).
- `staged` → staged changes only.
- A git rev, range (`HEAD~5..HEAD`), or tag (`v1.2.0..v1.3.0`) → that committed scope.

Invoke the `changelog` skill via the `Skill` tool, passing `$ARGUMENTS` verbatim as `args`, and relay its summary back to the user.
