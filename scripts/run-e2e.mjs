#!/usr/bin/env node
/**
 * Runs the Playwright suite against a disposable, migrated PostgreSQL database.
 *
 *   TEST_DATABASE_URL=postgresql://user:pass@host:port/postgres npm run test:e2e [-- playwright args]
 *
 * Creates sd_test_e2e_<random>, applies migrations, runs `playwright test` with the
 * production server pointed at it (with a throwaway admin seeded for the admin journey),
 * then always drops the database. Requires a prior
 * `npm run build`. Never touches any other database.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import pg from "pg";

const adminUrl = process.env.TEST_DATABASE_URL;
if (!adminUrl) {
  console.error(
    "TEST_DATABASE_URL is required (a Postgres URL whose user can CREATE DATABASE, e.g.\n" +
      "postgresql://spindestiny:spindestiny_dev@localhost:5434/postgres)."
  );
  process.exit(1);
}

const name = `sd_test_e2e_${randomBytes(4).toString("hex")}`;
const url = new URL(adminUrl);
url.pathname = `/${name}`;
const databaseUrl = url.toString();

const admin = new pg.Client({ connectionString: adminUrl });
await admin.connect();
await admin.query(`CREATE DATABASE "${name}"`);

let status = 1;
try {
  execFileSync("npx", ["prisma", "migrate", "deploy", "--config", "prisma/config.ts"], {
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: ["ignore", "ignore", "inherit"],
  });
  // A throwaway admin for the Phase 6 admin journey (random password, this run only).
  const adminEmail = "e2e-admin@example.test";
  const adminPassword = randomBytes(18).toString("base64url");
  execFileSync("npx", ["tsx", "prisma/seed.ts"], {
    env: {
      ...process.env,
      DATABASE_URL: databaseUrl,
      ADMIN_EMAIL: adminEmail,
      ADMIN_PASSWORD: adminPassword,
    },
    stdio: ["ignore", "ignore", "inherit"],
  });
  const result = spawnSync("npx", ["playwright", "test", ...process.argv.slice(2)], {
    stdio: "inherit",
    env: {
      ...process.env,
      E2E_DATABASE_URL: databaseUrl,
      E2E_APP_HMAC_SECRET: randomBytes(32).toString("base64url"),
      E2E_ADMIN_EMAIL: adminEmail,
      E2E_ADMIN_PASSWORD: adminPassword,
    },
  });
  status = result.status ?? 1;
} finally {
  if (!name.startsWith("sd_test_e2e_")) throw new Error(`refusing to drop ${name}`);
  await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  await admin.end();
}
process.exit(status);
