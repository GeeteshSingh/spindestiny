import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Client } from "pg";

const ROOT = join(import.meta.dirname, "../../..");
const PRISMA = join(ROOT, "node_modules", ".bin", "prisma");
export const DB_PREFIX = "sd_test_";

export function requireAdminUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      "TEST_DATABASE_URL is required (a Postgres URL whose user can CREATE DATABASE, e.g. " +
        "postgresql://spindestiny:spindestiny_dev@localhost:5434/postgres)."
    );
  }
  return url;
}

/**
 * A migrated throwaway database with a deliberately locale-sensitive default collation
 * (Danish ICU, ADR-021). Call `drop()` in afterAll.
 */
export async function createTestDatabase() {
  const adminUrl = requireAdminUrl();
  const name = `${DB_PREFIX}${randomBytes(4).toString("hex")}`;
  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  const dbUrl = url.toString();

  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(
    `CREATE DATABASE "${name}" TEMPLATE template0 ENCODING 'UTF8'
     LOCALE_PROVIDER icu ICU_LOCALE 'da' LOCALE 'en_US.utf8'`
  );
  execFileSync(PRISMA, ["migrate", "deploy", "--config", "prisma/config.ts"], {
    cwd: ROOT,
    env: { ...process.env, DATABASE_URL: dbUrl },
    encoding: "utf8",
  });

  const queries: { query: string; params: string }[] = [];
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: dbUrl }),
    log: [{ emit: "event", level: "query" }],
  });
  prisma.$on("query", (e) => queries.push({ query: e.query, params: e.params }));

  return {
    name,
    url: dbUrl,
    prisma,
    /** SQL statements Prisma has sent, for EXPLAIN checks. */
    queries,
    async drop() {
      await prisma.$disconnect();
      if (!name.startsWith(DB_PREFIX)) throw new Error(`refusing to drop ${name}`);
      await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await admin.end();
    },
  };
}
