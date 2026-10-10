import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Integration tests run against a real PostgreSQL server (TEST_DATABASE_URL).
// They create and drop their own throwaway databases.
//
// Deliberately non-UTC process time zone (ADR-022): timestamp handling must not depend
// on the server's local time. Set here, before workers start, so they inherit it.
process.env.TZ = "Asia/Kolkata";

export default defineConfig({
  // JSX support: the reel pipeline test renders the video frames (Phase 15).
  plugins: [react()],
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
