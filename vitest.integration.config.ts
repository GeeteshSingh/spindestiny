import { defineConfig } from "vitest/config";

// Integration tests run against a real PostgreSQL server (TEST_DATABASE_URL).
// They create and drop their own throwaway databases.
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
