// @vitest-environment node
import { Prisma, type PrismaClient } from "@prisma/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfigError } from "@/lib/server/diagnose";
import {
  READINESS_CACHE_MS,
  cachedReadiness,
  readiness,
  readinessResponse,
  resetReadinessCache,
  withTimeout,
} from "@/lib/server/readiness";

const SECRET = "s".repeat(40);
const CRON = "c".repeat(40);
const ENV = { NODE_ENV: "production", APP_HMAC_SECRET: SECRET, CRON_SECRET: CRON };
const known = (code: string, kind?: string) =>
  new Prisma.PrismaClientKnownRequestError("x", {
    code,
    clientVersion: "7",
    meta: kind ? { driverAdapterError: { cause: { kind } } } : undefined,
  });

/** A fake client: counts queries and answers with `impl`. */
function fakeDb(impl: () => unknown) {
  const db = {
    calls: 0,
    $queryRaw: () => {
      db.calls++;
      return Promise.resolve().then(impl);
    },
  };
  return db as unknown as PrismaClient & { calls: number };
}

beforeEach(() => resetReadinessCache());
afterEach(() => vi.useRealTimers());

describe("readiness checks (one query)", () => {
  it("ready when configuration loads and the newest migration is recorded", async () => {
    const db = fakeDb(() => [{ found: true }]);
    expect(await readiness(() => db, ENV)).toEqual({
      ready: true,
      checks: { config: "ok", database: "ok", migrations: "ok" },
    });
    expect(db.calls).toBe(1);
  });

  it("a database with no migrations table is reachable but not migrated", async () => {
    const r = await readiness(
      () =>
        fakeDb(() => {
          throw known("P2010", "TableDoesNotExist");
        }),
      ENV
    );
    expect(r.checks).toEqual({ config: "ok", database: "ok", migrations: "migrations_pending" });
    const pending = await readiness(() => fakeDb(() => [{ found: false }]), ENV);
    expect(pending.checks.migrations).toBe("migrations_pending");
  });

  it("names the failing layer", async () => {
    expect(
      (
        await readiness(() => {
          throw new ConfigError("config_database_url_missing", "DATABASE_URL is not set.");
        }, ENV)
      ).checks
    ).toEqual({ config: "ok", database: "config_database_url_missing", migrations: "skipped" });
    expect(
      (await readiness(() => fakeDb(() => [{ found: true }]), { NODE_ENV: "production" })).checks
        .config
    ).toBe("config_hmac_secret_invalid");
    expect(
      (
        await readiness(
          () =>
            fakeDb(() => {
              throw known("P2010", "DatabaseNotReachable");
            }),
          ENV
        )
      ).checks.database
    ).toBe("db_unreachable");
    expect(
      (
        await readiness(
          () =>
            fakeDb(() => {
              throw known("P2010", "AuthenticationFailed");
            }),
          ENV
        )
      ).checks.database
    ).toBe("db_auth_failed");
  });
});

describe("timeouts", () => {
  it("clears its timer when the check finishes, and when it times out", async () => {
    vi.useFakeTimers();
    await withTimeout(Promise.resolve(1), 4000);
    expect(vi.getTimerCount()).toBe(0);
    const slow = readiness(() => fakeDb(() => new Promise(() => {})), ENV, 50);
    await vi.advanceTimersByTimeAsync(60);
    expect((await slow).checks.database).toBe("db_unreachable");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("a query failing after the timeout doesn't cause an unhandled rejection", async () => {
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    let fail!: (e: Error) => void;
    const late = new Promise<never>((_, reject) => (fail = reject));
    await expect(withTimeout(late, 10)).rejects.toThrow(/ETIMEDOUT/);
    fail(new Error("late failure"));
    await new Promise((r) => setTimeout(r, 20));
    process.off("unhandledRejection", unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });
});

describe("cost control", () => {
  it("shares one in-flight check and caches the result briefly", async () => {
    const db = fakeDb(() => [{ found: true }]);
    let t = 1_000_000;
    const now = () => t;
    await Promise.all([1, 2, 3, 4, 5].map(() => cachedReadiness(() => db, { env: ENV, now })));
    expect(db.calls).toBe(1);
    await cachedReadiness(() => db, { env: ENV, now });
    expect(db.calls).toBe(1);
    t += READINESS_CACHE_MS + 1;
    await cachedReadiness(() => db, { env: ENV, now });
    expect(db.calls).toBe(2);
  });
});

describe("public response", () => {
  it("is minimal without the cron credential", async () => {
    const ok = await readinessResponse(null, () => fakeDb(() => [{ found: true }]), { env: ENV });
    expect(ok).toEqual({ status: 200, body: { status: "ready" } });
    resetReadinessCache();
    const bad = await readinessResponse(
      "Bearer wrong",
      () =>
        fakeDb(() => {
          throw known("P2010", "TableDoesNotExist");
        }),
      { env: ENV }
    );
    expect(bad).toEqual({ status: 503, body: { status: "not_ready" } });
    expect(JSON.stringify(bad)).not.toMatch(/migrations|config|database|_pending|db_/);
  });

  it("includes reason codes only for the cron credential", async () => {
    const r = await readinessResponse(
      `Bearer ${CRON}`,
      () =>
        fakeDb(() => {
          throw known("P2010", "TableDoesNotExist");
        }),
      { env: ENV }
    );
    expect(r).toEqual({
      status: 503,
      body: {
        status: "not_ready",
        checks: { config: "ok", database: "ok", migrations: "migrations_pending" },
      },
    });
    resetReadinessCache();
    const weak = await readinessResponse("Bearer short", () => fakeDb(() => [{ found: true }]), {
      env: { ...ENV, CRON_SECRET: "short" },
    });
    expect(weak.body).toEqual({ status: "ready" });
  });
});

describe("route", () => {
  it("answers uncached with the minimal body", async () => {
    vi.resetModules();
    vi.doMock("@/lib/db", () => ({ getDb: () => fakeDb(() => [{ found: true }]) }));
    vi.stubEnv("APP_HMAC_SECRET", SECRET);
    vi.stubEnv("CRON_SECRET", "");
    const { GET } = await import("@/app/api/health/ready/route");
    const { NextRequest } = await import("next/server");
    const res = await GET(new NextRequest("http://localhost/api/health/ready"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ status: "ready" });
    vi.doUnmock("@/lib/db");
    vi.unstubAllEnvs();
  });
});

describe("missing-migrations detection is narrow", () => {
  it("only a missing migrations table counts as not migrated", async () => {
    const withMessage = (message: string, kind?: string) => {
      const e = new Prisma.PrismaClientKnownRequestError(message, {
        code: "P2010",
        clientVersion: "7",
        meta: kind ? { driverAdapterError: { cause: { kind } } } : undefined,
      });
      return () => {
        throw e;
      };
    };
    const denied = await readiness(
      () =>
        fakeDb(
          withMessage("permission denied for table _prisma_migrations", "DatabaseAccessDenied")
        ),
      ENV
    );
    expect(denied.checks).toEqual({
      config: "ok",
      database: "db_auth_failed",
      migrations: "skipped",
    });
    const deniedNoKind = await readiness(
      () => fakeDb(withMessage("permission denied for table _prisma_migrations")),
      ENV
    );
    expect(deniedNoKind.checks.migrations).toBe("skipped");
    expect(deniedNoKind.checks.database).not.toBe("ok");
    const missingNoKind = await readiness(
      () => fakeDb(withMessage('relation "_prisma_migrations" does not exist')),
      ENV
    );
    expect(missingNoKind.checks).toEqual({
      config: "ok",
      database: "ok",
      migrations: "migrations_pending",
    });
  });
});
