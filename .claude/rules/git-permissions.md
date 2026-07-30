# Rule: don't touch git without being asked

Never run `git commit`, `git push`, or any other git command that changes repo/git state (`add`, `branch`, `checkout`, `reset`, `merge`, `rebase`, `stash`, `tag`, `remote`, `config`, `init`, etc.) unless the user explicitly asks for that action in the current turn. Completing a task is never by itself permission to commit it.

Read-only lookups (`git status`, `git diff`, `git log`) are fine to run proactively — e.g. as a safety check before an edit.

`.claude/settings.json` mirrors this: those mutating subcommands are listed in `permissions.ask`, so they always prompt regardless of any broader allow rule.
