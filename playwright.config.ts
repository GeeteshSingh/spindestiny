import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);

// The game flow needs a real, migrated, disposable database. `npm run test:e2e`
// (scripts/run-e2e.mjs) creates one and sets these variables.
const databaseUrl = process.env.E2E_DATABASE_URL;
if (!databaseUrl) {
  throw new Error(
    "E2E_DATABASE_URL is not set. Run the browser tests with `npm run test:e2e` " +
      "(requires TEST_DATABASE_URL), which creates and drops a disposable database."
  );
}

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  // Chromium always; Firefox on request (E2E_FIREFOX=1, needs `npx playwright install firefox`).
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    ...(process.env.E2E_FIREFOX === "1"
      ? [{ name: "firefox", use: { ...devices["Desktop Firefox"] } }]
      : []),
  ],
  // Tests run against the production build: `npm run build` first.
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      ...(process.env as Record<string, string>),
      DATABASE_URL: databaseUrl,
      APP_HMAC_SECRET: process.env.E2E_APP_HMAC_SECRET ?? "e2e-only-secret-not-for-production-0000",
      // Many sessions start from one local IP during the suite.
      RATE_LIMIT_NEW_SESSIONS_PER_HOUR: "100000",
      RATE_LIMIT_NEW_SESSIONS_PER_MINUTE: "100000",
      RATE_LIMIT_REVEALS_PER_MINUTE: "100000",
    },
  },
});
