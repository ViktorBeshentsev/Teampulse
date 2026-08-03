# TeamPulse — Product Specification

TeamPulse is an internal dashboard for an engineering team: a single place to see tasks, the notes attached to them, team activity in numbers, and the link to GitHub. It replaces the usual mix of a task board, scattered notes, and hand-made status reports.

There is deliberately no authentication or sign-up. Users are seeded in advance (5 people), and the "current user" is chosen via a switcher in the header rather than a login flow.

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
| Tasks | Task board: create, statuses, assignees, priorities, due dates, filters and search. The heart of the product. | **Built** — CRUD, status/priority filtering, free-text assignees, and priorities (low/medium/high/urgent, default medium) exist (`.claude/docs/api.md`, `.claude/docs/web.md`); due dates and search are not yet implemented. |
| Notes | Markdown notes attached to a task or standalone, with edit history. | Planned |
| Analytics | Dashboard in numbers: tasks by status, workload by assignee, average time-to-close, trend over a period. The data source for reports. | Planned — the underlying data (`task_events` history, per-assignee grouping) now exists in Postgres and is queryable via `tools/mcp-teampulse` (see `.claude/docs/mcp-teampulse.md`), but there is no `apps/web`/`apps/api` surface yet for the product's own user roles to reach it. |
| Integrations | Two-way link with GitHub: task ↔ issue, plus the status of a linked PR. | Planned |
| Reports | Export of Analytics data to Excel and PDF; a sprint-summary presentation in PPTX. | Planned |
| Notifications | Realtime notifications (WebSocket): task status change, assignment, approaching due date. | Planned |
