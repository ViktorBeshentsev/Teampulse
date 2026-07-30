# Rule: always write tests

Every package has Vitest wired up (`pnpm test` at the root, or `pnpm --filter <pkg> test`).

New code — a route, a repository method, a hook, a component with real logic — needs a test alongside it, following the existing colocated `*.test.ts(x)` pattern. Pure/presentational pass-through code doesn't need a dedicated test just to hit a number.
