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
    // A returning player: the display name (ADR-036) is remembered on this device, so the
    // flows can spin straight away. display-name.spec covers a first visit without one.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: `http://localhost:${PORT}`,
          localStorage: [{ name: "sd-player-name", value: "E2E Player" }],
        },
      ],
    },
  },
  // Chromium always. On request: Firefox (E2E_FIREFOX=1), WebKit (E2E_WEBKIT=1) and
  // mobile devices (E2E_MOBILE=1: Pixel 7 on Chromium, iPhone 14 on WebKit).
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    ...(process.env.E2E_FIREFOX === "1"
      ? [{ name: "firefox", use: { ...devices["Desktop Firefox"] } }]
      : []),
    ...(process.env.E2E_WEBKIT === "1"
      ? [{ name: "webkit", use: { ...devices["Desktop Safari"] } }]
      : []),
    ...(process.env.E2E_MOBILE === "1"
      ? [
          { name: "mobile-chromium", use: { ...devices["Pixel 7"] } },
          { name: "mobile-webkit", use: { ...devices["iPhone 14"] } },
        ]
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
