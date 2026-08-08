import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    proxy: {
      "/health": "http://localhost:3001",
      "/tasks": "http://localhost:3001",
      "/users": "http://localhost:3001",
      "/notes": "http://localhost:3001",
      "/auth": "http://localhost:3001",
      "/workspaces": "http://localhost:3001",
      "/boards": "http://localhost:3001",
      "/board-columns": "http://localhost:3001",
      "/sprints": "http://localhost:3001",
      "/invitations": "http://localhost:3001",
      "/notifications": "http://localhost:3001",
      "/uploads": "http://localhost:3001",
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
    coverage: {
      include: ["src/**/*.{ts,tsx}"],
    },
  },
});
