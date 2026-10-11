import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readiness } from "@/lib/server/readiness";
import { createTestDatabase, requireAdminUrl } from "./helpers/database";

/** Readiness against real Postgres targets: migrated, empty, unreachable, wrong password. */

const ENV = { NODE_ENV: "production", APP_HMAC_SECRET: "s".repeat(40) };
let migrated: Awaited<ReturnType<typeof createTestDatabase>>;
let emptyName: string;
const clients: PrismaClient[] = [];
const client = (url: string) => {
  const c = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url, connectionTimeoutMillis: 3000 }),
  });
  clients.push(c);
  return c;
};
const urlFor = (name: string) => {
  const u = new URL(requireAdminUrl());
  u.pathname = `/${name}`;
  return u.toString();
};

beforeAll(async () => {
  migrated = await createTestDatabase();
  emptyName = `sd_test_empty_${Date.now()}`;
  const admin = new Client({ connectionString: requireAdminUrl() });
  await admin.connect();
  await admin.query(`CREATE DATABASE "${emptyName}"`);
  await admin.end();
});
afterAll(async () => {
  for (const c of clients) await c.$disconnect();
  await migrated?.drop();
  const admin = new Client({ connectionString: requireAdminUrl() });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS "${emptyName}"`);
  await admin.end();
});

describe("GET /api/health/ready logic", () => {
  it("is ready on a fully migrated database", async () => {
    expect(await readiness(() => migrated.prisma, ENV)).toEqual({
      ready: true,
      checks: { config: "ok", database: "ok", migrations: "ok" },
    });
  });

  it("reports an un-migrated database as migrations_pending", async () => {
    expect((await readiness(() => client(urlFor(emptyName)), ENV)).checks).toEqual({
      config: "ok",
      database: "ok",
      migrations: "migrations_pending",
    });
  });

  it("reports unreachable servers and wrong credentials", async () => {
    expect(
      (await readiness(() => client("postgresql://u:p@127.0.0.1:5999/x"), ENV)).checks.database
    ).toBe("db_unreachable");
    const wrong = new URL(urlFor(emptyName));
    wrong.password = "definitely-wrong";
    expect((await readiness(() => client(wrong.toString()), ENV)).checks.database).toBe(
      "db_auth_failed"
    );
  });
});
