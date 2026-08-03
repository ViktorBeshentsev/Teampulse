# Rule: keep the README current

`README.md` is the human-facing entry point to the repo — what TeamPulse is, the tech stack, prerequisites, how to get it running, the scripts table, and project structure.

Whenever a change affects any of that — a new/changed script, a new prerequisite, a new top-level package, a changed dev workflow (e.g. a new way to run the app) — update `README.md` in the same change, not left for later. This is the human-facing companion to `documentation.md` (per-package technical detail) and `product-spec.md` (product vision): README stays focused on "what is this, how do I run it," not implementation detail — link to `.claude/docs/*.md` for that instead of duplicating it.
