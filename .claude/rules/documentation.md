# Rule: document the code

Every package has a corresponding file under [`.claude/docs/`](../docs/) (`api.md`, `web.md`, `shared.md`) describing its modules, routes, and data flow.

Update the relevant file whenever you add or change a module — a new route, component, hook, or schema should be reflected there in the same change that introduces it, not left for later. `CLAUDE.md` stays the high-level index; `.claude/docs/` is where the per-package detail lives.
