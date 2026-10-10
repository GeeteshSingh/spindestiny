import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import type { PrismaClient } from "@prisma/client";
import { logError } from "@/lib/server/log";
import { analyticsConfig } from "@/lib/analytics/config";
import { cleanupAnalytics } from "@/lib/analytics/collector";
import { cleanupRenders } from "@/lib/reels/service";
import type { VideoStore } from "@/lib/reels/storage";
import { cleanupSessions } from "@/lib/sessions/service";

/**
 * Scheduled retention cleanup (Phase 11). Vercel Cron calls it with
 * `Authorization: Bearer $CRON_SECRET`. Without a configured secret (≥ 32 characters)
 * the endpoint refuses every request, so it can never run unauthenticated.
 */

const digest = (value: string) => createHash("sha256").update(value).digest();

export function authorised(header: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 32 || !header) return false;
  // Compare fixed-length digests in constant time.
  return timingSafeEqual(digest(header), digest(`Bearer ${secret}`));
}

export async function runCleanup(
  request: NextRequest,
  deps: {
    db: PrismaClient;
    secret: string | undefined;
    now: () => Date;
    /** Reel video store (Phase 12); null when not configured, so files are left alone. */
    store?: VideoStore | null;
    /** Override for tests; defaults to ANALYTICS_RETENTION_DAYS. */
    analyticsRetentionDays?: number;
  }
) {
  const headers = { "Cache-Control": "no-store" };
  if (!authorised(request.headers.get("authorization"), deps.secret))
    return NextResponse.json({ error: { code: "unauthorized" } }, { status: 401, headers });
  try {
    const result = await cleanupSessions(deps.db, deps.now());
    const reels = await cleanupRenders({ db: deps.db, now: deps.now, store: deps.store ?? null });
    // Runs even when analytics is off, so switching it off still ages out old data.
    const analytics = await cleanupAnalytics(
      deps.db,
      deps.now(),
      deps.analyticsRetentionDays ?? analyticsConfig().retentionDays
    );
    return NextResponse.json({ ok: true, ...result, reels, analytics }, { headers });
  } catch (error) {
    logError("cron_cleanup_failed", {}, error);
    return NextResponse.json({ error: { code: "internal" } }, { status: 500, headers });
  }
}

/** Runs `job` for an authorised cron request (same secret and checks as the cleanup). */
export async function runCronJob(
  request: NextRequest,
  secret: string | undefined,
  name: string,
  job: () => Promise<Record<string, unknown>>
) {
  const headers = { "Cache-Control": "no-store" };
  if (!authorised(request.headers.get("authorization"), secret))
    return NextResponse.json({ error: { code: "unauthorized" } }, { status: 401, headers });
  try {
    return NextResponse.json({ ok: true, ...(await job()) }, { headers });
  } catch (error) {
    logError("cron_job_failed", { job: name }, error);
    return NextResponse.json({ error: { code: "internal" } }, { status: 500, headers });
  }
}
