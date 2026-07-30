# Rule: no Claude co-authorship in commits/PRs

`.claude/settings.json` sets `attribution.commit` and `attribution.pr` to empty strings.

Do not reintroduce a "Co-Authored-By: Claude" trailer, a Claude session link, or any similar attribution in commit messages or PR descriptions.
