---
description: Close test-coverage gaps for a module, file, or package without touching production code — dispatches to the `test-coverage` agent (usage: /test-coverage [<package>|<module-name-or-file-path>])
argument-hint: [<package>|<module-name-or-file-path>]
allowed-tools: Agent
---

Launch the `test-coverage` agent (`Agent` tool, `subagent_type: "test-coverage"`) targeting `$ARGUMENTS`.

- If `$ARGUMENTS` is empty, ask the user what to target (a package — `apps/web`, `apps/api`, `packages/shared`, `tools/mcp-teampulse` — a file path, or a module name) instead of guessing.
- Otherwise pass `$ARGUMENTS` straight through as the agent's target in your prompt to it, along with enough context (repo root, that it's a pnpm workspace, `pnpm --filter <package> coverage` is how coverage is run) for it to act without needing to ask you anything back.
- The agent is restricted (via its own hooks) to writing only `**/*.test.ts` — it cannot touch production code or `.test.tsx` files, no matter what the target contains. That restriction lives on the agent, not here; this command is just the entry point.
- Wait for the agent to finish, then relay its full before/after coverage report to the user — numbers and all, not a paraphrase.
