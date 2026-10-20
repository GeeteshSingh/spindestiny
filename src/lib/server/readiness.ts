import type { PrismaClient } from "@prisma/client";
import { authorised } from "./bearer";
import { diagnosticCode, type ReasonCode } from "./diagnose";
import { loadServerConfig } from "./config";
import { logWarning } from "./log";

/**
 * Deployment readiness (GET /api/health/ready).
 *
 * Public callers get only {"status":"ready"} or {"status":"not_ready"}. Reason codes
 * (never values) are returned only to requests carrying the existing cron credential
 * (`Authorization: Bearer $CRON_SECRET`), and are always written to the server log.
 *
 * Cost control: one small query per check, a timeout whose timer is always cleared,
 * one shared in-flight check per instance, and a short result cache. The shared
 * Prisma client is never disconnected here.
 */

/** The newest migration in prisma/migrations (a unit test keeps this in sync). */
export const LATEST_MIGRATION = "20261020000000_battle_arena_v1";
export const READINESS_TIMEOUT_MS = 4000;
export const READINESS_CACHE_MS = 10_000;

export type Check = "ok" | ReasonCode | "migrations_pending" | "skipped";
export type Readiness = {
  ready: boolean;
  checks: { config: Check; database: Check; migrations: Check };
};

/** Resolves with `work`, or rejects after `ms`; the timer is cleared either way. */
export async function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("ETIMEDOUT readiness check")), ms);
  });
  // A late failure of `work` after the timeout must not become an unhandled rejection.
  work.catch(() => {});
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * True only when the migrations table itself doesn't exist (nothing migrated yet). The
 * readiness query touches no other table. Permission, connection and other errors that
 * merely mention the table are NOT treated as "not migrated".
 */
export const isMissingMigrationsTable = (error: unknown): boolean => {
  const kind = (error as { meta?: { driverAdapterError?: { cause?: { kind?: string } } } })?.meta
    ?.driverAdapterError?.cause?.kind;
  if (kind) return kind === "TableDoesNotExist";
  return /relation "?_prisma_migrations"? does not exist/i.test(
    String((error as Error)?.message ?? "")
  );
};

export async function readiness(
  getDb: () => PrismaClient,
  env: Record<string, string | undefined> = process.env,
  timeoutMs = READINESS_TIMEOUT_MS
): Promise<Readiness> {
  const checks: Readiness["checks"] = { config: "ok", database: "skipped", migrations: "skipped" };
  try {
    loadServerConfig(env);
  } catch (error) {
    checks.config = diagnosticCode(error);
  }
  let db: PrismaClient | null = null;
  try {
    db = getDb();
  } catch (error) {
    checks.database = diagnosticCode(error);
  }
  if (db) {
    try {
      // One query answers both: the database is reachable, and the newest migration ran.
      const rows = await withTimeout(
        db.$queryRaw<{ found: boolean }[]>`
          SELECT EXISTS (
            SELECT 1 FROM "_prisma_migrations"
            WHERE migration_name = ${LATEST_MIGRATION} AND finished_at IS NOT NULL
              AND rolled_back_at IS NULL
          ) AS found`,
        timeoutMs
      );
      checks.database = "ok";
      checks.migrations = rows[0]?.found ? "ok" : "migrations_pending";
    } catch (error) {
      if (isMissingMigrationsTable(error)) {
        checks.database = "ok"; // reachable, but nothing has been migrated
        checks.migrations = "migrations_pending";
      } else {
        checks.database = diagnosticCode(error);
      }
    }
  }
  return {
    ready: checks.config === "ok" && checks.database === "ok" && checks.migrations === "ok",
    checks,
  };
}

let cached: { at: number; result: Readiness } | null = null;
let inflight: Promise<Readiness> | null = null;

/** Test helper. */
export function resetReadinessCache() {
  cached = null;
  inflight = null;
}

/** One shared check per instance at a time, reused for READINESS_CACHE_MS. */
export async function cachedReadiness(
  getDb: () => PrismaClient,
  options: {
    env?: Record<string, string | undefined>;
    now?: () => number;
    timeoutMs?: number;
  } = {}
): Promise<Readiness> {
  const now = options.now ?? Date.now;
  if (cached && now() - cached.at < READINESS_CACHE_MS) return cached.result;
  inflight ??= readiness(getDb, options.env, options.timeoutMs)
    .then((result) => {
      cached = { at: now(), result };
      if (!result.ready) logWarning("readiness_failed", result.checks);
      return result;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export type ReadinessBody = { status: "ready" | "not_ready"; checks?: Readiness["checks"] };

/** Response for GET /api/health/ready: minimal publicly, detailed for the cron credential. */
export async function readinessResponse(
  authorization: string | null,
  getDb: () => PrismaClient,
  options: Parameters<typeof cachedReadiness>[1] = {}
): Promise<{ status: 200 | 503; body: ReadinessBody }> {
  const env = options.env ?? process.env;
  const result = await cachedReadiness(getDb, { ...options, env });
  const body: ReadinessBody = { status: result.ready ? "ready" : "not_ready" };
  if (authorised(authorization, env.CRON_SECRET)) body.checks = result.checks;
  return { status: result.ready ? 200 : 503, body };
}
