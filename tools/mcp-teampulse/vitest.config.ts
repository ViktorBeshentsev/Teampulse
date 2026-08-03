import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Both test files exercise the same real Postgres tables with
    // table-wide queries (no per-test id scoping) — running files in
    // parallel causes cross-file collisions, so force sequential execution.
    fileParallelism: false,
    coverage: {
      include: ["src/**/*.ts"],
    },
  },
});
