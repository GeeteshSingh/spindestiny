import { defineConfig } from "vitest/config";

// Integration tests run against a real PostgreSQL server (TEST_DATABASE_URL).
// They create and drop their own throwaway databases.
//
// Deliberately non-UTC process time zone (ADR-022): timestamp handling must not depend
// on the server's local time. Set here, before workers start, so they inherit it.
process.env.TZ = "Asia/Kolkata";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 180_000,
    hookTimeout: 180_000,
  },
  resolve: {
    alias: {
      "@": import.meta.dirname + "/src",
    },
  },
});
