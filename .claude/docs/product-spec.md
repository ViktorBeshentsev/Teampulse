# TeamPulse — Product Specification

TeamPulse is an internal dashboard for an engineering team: a single place to see tasks, the notes attached to them, team activity in numbers, and the link to GitHub. It replaces the usual mix of a task board, scattered notes, and hand-made status reports.

There is deliberately no authentication or sign-up. Users are seeded in advance (5 people, `apps/api`'s `users` table — see `.claude/docs/api.md`), and tasks reference them by `assigneeId`. The "current user" switcher in the header (choosing *which* seeded user you're acting as) is not yet built — today every user can see and edit every task, there's just no per-user session/identity layer yet.

## Users

| Role | What they do |
| --- | --- |
| Engineer | Manages their own tasks, writes notes, checks their own workload. |
| Team lead | Sees team workload and stale tasks, exports reports for status updates. |
| Observer (PM) | Views the dashboard and reports, does not edit. |

## Modules

What the product becomes in its final form, and what's built today.

| Module | What it is in the final form | Status |
| --- | --- | --- |
| Tasks | Task board: create, statuses, assignees, priorities, due dates, filters and search. The heart of the product. | **Built** — CRUD, status/priority filtering, and priorities (low/medium/high/urgent, default medium) exist (`.claude/docs/api.md`, `.claude/docs/web.md`); assignees are now a real `assigneeId → users` reference (an assignee picker in `apps/web`, backed by a seeded `users` table), not free text. Due dates and search are not yet implemented. |
| Notes | Markdown notes attached to a task or standalone, with edit history. | **Built** — CRUD on notes (`.claude/docs/api.md`), attach-to-task or standalone, Markdown rendering in `apps/web` (`.claude/docs/web.md`); edit/delete history is now recorded in Postgres (`note_events`, mirroring `task_events`), but it's DB-only today: no `apps/api` route or `apps/web` surface exposes it yet, and unlike `task_events`, no `tools/mcp-teampulse` tool queries it either — only reachable directly (e.g. via the `postgres` MCP server or `psql`). |
| Analytics | Dashboard in numbers: tasks by status, workload by assignee, average time-to-close, trend over a period. The data source for reports. | Planned — the underlying data (`task_events` history, per-assignee grouping) now exists in Postgres and is queryable via `tools/mcp-teampulse` (see `.claude/docs/mcp-teampulse.md`), but there is no `apps/web`/`apps/api` surface yet for the product's own user roles to reach it. |
| Integrations | Two-way link with GitHub: task ↔ issue, plus the status of a linked PR. | **Built** — a "Create issue" action on each task creates a real GitHub issue (title/description from the task), stores `githubIssueNumber`/`githubIssueUrl` on the task, and records a `github_issue_created` event; the linked issue's PR status (open/closed/merged) is shown via a best-effort GitHub search-API lookup. See `.claude/docs/api.md`'s Integrations routes and `.claude/docs/web.md`'s `GithubIntegration` sub-component. |
| Reports | Export of Analytics data to Excel and PDF; a sprint-summary presentation in PPTX. | Planned |
| Notifications | Realtime notifications (WebSocket): task status change, assignment, approaching due date. | Planned |
