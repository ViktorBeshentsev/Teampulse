import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // postgres-task-repository.test.ts and user-repository.test.ts both
    // exercise the same real Postgres tables with table-wide queries (no
    // per-test id scoping) — running them in parallel causes cross-file
    // collisions, so force sequential execution (same reasoning as
    // tools/mcp-teampulse/vitest.config.ts).
    fileParallelism: false,
    coverage: {
      include: ["src/**/*.ts"],
    },
  },
});
