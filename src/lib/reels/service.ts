import { Prisma, type PrismaClient, type ReelRender } from "@prisma/client";
import { REEL_TEMPLATE, type ReelPace } from "@/config/reel-template";
import { PUBLIC_ID_PATTERN } from "@/lib/sessions/crypto";
import { rulesForVersion } from "@/lib/generation/rules";
import { logWarning, redact } from "@/lib/server/log";
import {
  appendEventsLocked,
  matchesStoredCharacter,
  replayEvents,
  type EventDraft,
} from "./events";
import { selectReelReactions, withCommentary, type CommentaryProvider } from "./reactions";
import { loadThresholds } from "./thresholds";
import { buildReelScript, type ReelScript } from "./script";
import type { VideoStore } from "./storage";

/**
 * Reel render jobs (Phase 12, ADR-031): request → queue → render (worker) → stored video.
 *
 * - One job per (character, template version): repeated requests return the same job.
 * - The render script is frozen at request time from the replayed event log, and only
 *   if the log recreates the stored character exactly.
 * - Workers claim jobs with a lease (row lock + SKIP LOCKED); a crashed worker's job is
 *   taken over after the lease ends. Completion is fenced by the attempt number, so a
 *   worker that lost its lease can't overwrite the new owner's result.
 * - Failures retry with backoff up to `maxAttempts`, then stay FAILED until an admin
 *   retries. The website never waits on any of this.
 */

/** Instagram Reels limits (verified 2026-10-10, Meta Graph API ig-user/media reference). */
export const PLATFORM_LIMITS = {
  minDurationMs: 3_000,
  maxDurationMs: 15 * 60 * 1000,
  maxBytes: 300 * 1024 * 1024,
} as const;

export const RENDER_LEASE_MS = 10 * 60 * 1000;
export const RETRY_BACKOFF_MS = [60_000, 5 * 60_000, 15 * 60_000];
/** Retention (ADR-031). */
export const UNPUBLISHED_VIDEO_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
export const FAILED_JOB_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
export const EXPIRED_JOB_RETENTION_MS = 180 * 24 * 60 * 60 * 1000;

export type ReelDeps = {
  db: PrismaClient;
  now: () => Date;
  /** Host shown on the closing card, e.g. "spindestiny.example". Empty hides it. */
  site: string;
  commentary?: CommentaryProvider | null;
};

type Tx = Prisma.TransactionClient;

const renderEvent = (
  type:
    | "VIDEO_RENDER_REQUESTED"
    | "VIDEO_RENDER_COMPLETED"
    | "VIDEO_RENDER_FAILED"
    | "CHARACTER_REACTION_SELECTED",
  key: string,
  outcome: Prisma.InputJsonValue
): EventDraft => ({ type, dedupeKey: key, outcome });

async function adminAudit(
  tx: Tx,
  adminId: string | null | undefined,
  action: string,
  renderId: string,
  details: Prisma.InputJsonValue = {}
) {
  if (!adminId) return;
  await tx.auditEvent.create({
    data: { adminId, action, targetType: "reel_render", targetId: renderId, details },
  });
}

// --- Request -------------------------------------------------------------------

export type RequestResult =
  | { outcome: "queued" | "requeued" | "exists"; render: ReelRender }
  | { outcome: "not_found" }
  | { outcome: "not_eligible"; reason: string };

/** Builds the frozen script for a character from its event log, or says why it can't. */
export async function scriptFor(
  deps: ReelDeps,
  characterId: string,
  pace: ReelPace
): Promise<{ ok: true; script: ReelScript } | { ok: false; reason: string }> {
  const character = await deps.db.character.findUnique({ where: { id: characterId } });
  if (!character?.completedAt) return { ok: false, reason: "not_completed" };
  if (character.hiddenAt) return { ok: false, reason: "hidden" };
  const events = await deps.db.spinEvent.findMany({
    where: { sessionId: character.sessionId },
    orderBy: { seq: "asc" },
  });
  // Characters completed before Phase 12 have no event log: no reel (never invented).
  if (events.length === 0) return { ok: false, reason: "no_event_log" };
  const replay = replayEvents(events, rulesForVersion);
  if (!replay.ok) return { ok: false, reason: `event_log_${replay.reason}` };
  if (!matchesStoredCharacter(replay.character, character))
    return { ok: false, reason: "event_log_mismatch" };

  const thresholds = await loadThresholds(deps.db);
  const recent = await deps.db.reelRender.findMany({
    where: { characterId: { not: characterId } },
    orderBy: { createdAt: "desc" },
    take: thresholds.cooldownReels,
    select: { reactionIds: true },
  });
  const reactions = selectReelReactions(
    replay.character,
    recent.map((r) => r.reactionIds),
    { thresholds }
  );
  const [first, ...rest] = reactions.verdict;
  const verdict = [
    await withCommentary(deps.commentary ?? null, replay.character, first!),
    ...rest,
  ];
  const script = buildReelScript(
    rulesForVersion(replay.character.rulesVersion),
    replay.character,
    { hook: reactions.hook, verdict },
    { pace, site: deps.site }
  );
  return { ok: true, script };
}

export async function requestRender(
  deps: ReelDeps,
  input: { characterId: string; adminId?: string | null; pace?: ReelPace }
): Promise<RequestResult> {
  if (!PUBLIC_ID_PATTERN.test(input.characterId)) return { outcome: "not_found" };
  const exists = await deps.db.character.findUnique({
    where: { id: input.characterId },
    select: { id: true },
  });
  if (!exists) return { outcome: "not_found" };

  const templateVersion = REEL_TEMPLATE.version;
  const existing = await deps.db.reelRender.findUnique({
    where: { characterId_templateVersion: { characterId: input.characterId, templateVersion } },
  });
  if (existing && ["QUEUED", "RENDERING", "SUCCEEDED"].includes(existing.status))
    return { outcome: "exists", render: existing };

  const built = await scriptFor(deps, input.characterId, input.pace ?? "standard");
  if (!built.ok) return { outcome: "not_eligible", reason: built.reason };
  const { script } = built;
  const now = deps.now();

  try {
    return await deps.db.$transaction(async (tx) => {
      const character = await tx.character.findUniqueOrThrow({
        where: { id: input.characterId },
        select: { sessionId: true },
      });
      let render: ReelRender;
      let outcome: "queued" | "requeued";
      if (existing) {
        // Only a finished-unsuccessfully job is requeued; anything else is left alone.
        const updated = await tx.reelRender.updateMany({
          where: { id: existing.id, status: { in: ["FAILED", "CANCELLED", "EXPIRED"] } },
          data: {
            status: "QUEUED",
            script: script as unknown as Prisma.InputJsonValue,
            reactionIds: script.reactionIds,
            requestCount: { increment: 1 },
            attempts: 0,
            leaseUntil: null,
            failureReason: null,
            storageKey: null,
            videoUrl: null,
            sizeBytes: null,
            durationMs: null,
            eligible: false,
            renderedAt: null,
            expiredAt: null,
            requestedById: input.adminId ?? null,
          },
        });
        render = await tx.reelRender.findUniqueOrThrow({ where: { id: existing.id } });
        if (updated.count === 0) return { outcome: "exists" as const, render };
        outcome = "requeued";
      } else {
        render = await tx.reelRender.create({
          data: {
            characterId: input.characterId,
            templateVersion,
            script: script as unknown as Prisma.InputJsonValue,
            reactionIds: script.reactionIds,
            requestedById: input.adminId ?? null,
            createdAt: now,
          },
        });
        outcome = "queued";
      }
      await appendEventsLocked(tx, character.sessionId, now, [
        renderEvent(
          "CHARACTER_REACTION_SELECTED",
          `render:${render.id}:${render.requestCount}:reactions`,
          {
            renderId: render.id,
            reactionIds: script.reactionIds,
          }
        ),
        renderEvent(
          "VIDEO_RENDER_REQUESTED",
          `render:${render.id}:${render.requestCount}:requested`,
          {
            renderId: render.id,
            templateVersion,
            pace: script.pace,
          }
        ),
      ]);
      await adminAudit(tx, input.adminId, "reel.request", render.id, {
        characterId: input.characterId,
        templateVersion,
      });
      return { outcome, render };
    });
  } catch (error) {
    // Two requests raced to create the job: return the winner's.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const winner = await deps.db.reelRender.findUnique({
        where: { characterId_templateVersion: { characterId: input.characterId, templateVersion } },
      });
      if (winner) return { outcome: "exists", render: winner };
    }
    throw error;
  }
}

// --- Worker side ---------------------------------------------------------------

export type ClaimedRender = {
  id: string;
  attempt: number;
  script: ReelScript;
  characterId: string;
};

const claimable = (now: Date): Prisma.ReelRenderWhereInput => ({
  OR: [
    { status: "QUEUED", OR: [{ leaseUntil: null }, { leaseUntil: { lte: now } }] },
    { status: "RENDERING", leaseUntil: { lt: now } },
  ],
});

/**
 * Takes the oldest claimable job (queued and due, or rendering with an expired lease).
 * Returns null when there's nothing to do. Safe to run from several workers.
 */
export async function claimNextRender(
  deps: Pick<ReelDeps, "db" | "now">,
  leaseMs = RENDER_LEASE_MS
): Promise<ClaimedRender | null> {
  for (let skip = 0; skip < 10; skip++) {
    const now = deps.now();
    const candidate = await deps.db.reelRender.findFirst({
      where: claimable(now),
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true },
      skip,
    });
    if (!candidate) return null;
    const claimed = await deps.db.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "ReelRender" WHERE id = ${candidate.id}::uuid FOR UPDATE SKIP LOCKED`;
      if (locked.length === 0) return null; // another worker has it
      const job = await tx.reelRender.findFirst({
        where: { id: candidate.id, ...claimable(now) },
        include: { character: { select: { sessionId: true, hiddenAt: true } } },
      });
      if (!job) return null;
      if (job.character.hiddenAt) {
        await tx.reelRender.update({
          where: { id: job.id },
          data: { status: "CANCELLED", leaseUntil: null, failureReason: "character_hidden" },
        });
        return null;
      }
      if (job.attempts >= job.maxAttempts) {
        // A worker died on the last attempt.
        await tx.reelRender.update({
          where: { id: job.id },
          data: { status: "FAILED", leaseUntil: null, failureReason: "lease_expired" },
        });
        await appendEventsLocked(tx, job.character.sessionId, now, [
          renderEvent(
            "VIDEO_RENDER_FAILED",
            `render:${job.id}:${job.requestCount}:${job.attempts}:failed`,
            { renderId: job.id, attempt: job.attempts, reason: "lease_expired", final: true }
          ),
        ]);
        return null;
      }
      const updated = await tx.reelRender.update({
        where: { id: job.id },
        data: {
          status: "RENDERING",
          attempts: { increment: 1 },
          leaseUntil: new Date(now.getTime() + leaseMs),
        },
      });
      return {
        id: updated.id,
        attempt: updated.attempts,
        script: updated.script as unknown as ReelScript,
        characterId: updated.characterId,
      };
    });
    if (claimed) return claimed;
  }
  return null;
}

export type CompleteOutcome = { outcome: "ok"; eligible: boolean } | { outcome: "stale" };

/** Records a finished video. `stale` means the job was taken over or cancelled meanwhile. */
export async function completeRender(
  deps: Pick<ReelDeps, "db" | "now">,
  claim: { id: string; attempt: number },
  video: { storageKey: string; url: string | null; sizeBytes: number; durationMs: number }
): Promise<CompleteOutcome> {
  const now = deps.now();
  return deps.db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "ReelRender" WHERE id = ${claim.id}::uuid FOR UPDATE`;
    const job = await tx.reelRender.findUnique({
      where: { id: claim.id },
      include: { character: { select: { sessionId: true, hiddenAt: true } } },
    });
    if (!job || job.status !== "RENDERING" || job.attempts !== claim.attempt)
      return { outcome: "stale" as const };
    const eligible =
      !job.character.hiddenAt &&
      video.durationMs >= PLATFORM_LIMITS.minDurationMs &&
      video.durationMs <= PLATFORM_LIMITS.maxDurationMs &&
      video.sizeBytes > 0 &&
      video.sizeBytes <= PLATFORM_LIMITS.maxBytes;
    await tx.reelRender.update({
      where: { id: job.id },
      data: {
        status: "SUCCEEDED",
        leaseUntil: null,
        storageKey: video.storageKey,
        videoUrl: video.url ?? `/api/admin/reels/${job.id}/video`,
        sizeBytes: video.sizeBytes,
        durationMs: video.durationMs,
        failureReason: null,
        eligible,
        renderedAt: now,
      },
    });
    await appendEventsLocked(tx, job.character.sessionId, now, [
      renderEvent(
        "VIDEO_RENDER_COMPLETED",
        `render:${job.id}:${job.requestCount}:${job.attempts}:completed`,
        {
          renderId: job.id,
          durationMs: video.durationMs,
          sizeBytes: video.sizeBytes,
          eligible,
        }
      ),
    ]);
    return { outcome: "ok" as const, eligible };
  });
}

/** Records a failed attempt: requeued with backoff, or FAILED once attempts run out. */
export async function failRender(
  deps: Pick<ReelDeps, "db" | "now">,
  claim: { id: string; attempt: number },
  error: unknown
): Promise<{ outcome: "retrying" | "failed" | "stale" }> {
  const now = deps.now();
  const reason = redact(error instanceof Error ? error.message : String(error)).slice(0, 200);
  return deps.db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "ReelRender" WHERE id = ${claim.id}::uuid FOR UPDATE`;
    const job = await tx.reelRender.findUnique({
      where: { id: claim.id },
      include: { character: { select: { sessionId: true } } },
    });
    if (!job || job.status !== "RENDERING" || job.attempts !== claim.attempt)
      return { outcome: "stale" as const };
    const final = job.attempts >= job.maxAttempts;
    const backoff = RETRY_BACKOFF_MS[Math.min(job.attempts - 1, RETRY_BACKOFF_MS.length - 1)]!;
    await tx.reelRender.update({
      where: { id: job.id },
      data: final
        ? { status: "FAILED", leaseUntil: null, failureReason: reason }
        : {
            status: "QUEUED",
            leaseUntil: new Date(now.getTime() + backoff),
            failureReason: reason,
          },
    });
    await appendEventsLocked(tx, job.character.sessionId, now, [
      renderEvent(
        "VIDEO_RENDER_FAILED",
        `render:${job.id}:${job.requestCount}:${job.attempts}:failed`,
        {
          renderId: job.id,
          attempt: job.attempts,
          reason,
          final,
        }
      ),
    ]);
    logWarning("reel_render_failed", { renderId: job.id, attempt: job.attempts, final });
    return { outcome: final ? ("failed" as const) : ("retrying" as const) };
  });
}

// --- Admin actions -------------------------------------------------------------

export type AdminReelResult =
  | { outcome: "ok"; render: ReelRender }
  | { outcome: "not_found" }
  | { outcome: "conflict"; status: string };

/** Requeues a FAILED or CANCELLED job with a fresh attempt budget (same frozen script). */
export async function retryRender(
  deps: Pick<ReelDeps, "db" | "now">,
  adminId: string,
  id: string
): Promise<AdminReelResult> {
  return deps.db.$transaction(async (tx) => {
    const job = await tx.reelRender.findUnique({ where: { id } });
    if (!job) return { outcome: "not_found" as const };
    const updated = await tx.reelRender.updateMany({
      where: { id, status: { in: ["FAILED", "CANCELLED"] } },
      data: {
        status: "QUEUED",
        attempts: 0,
        leaseUntil: null,
        requestCount: { increment: 1 },
        requestedById: adminId,
      },
    });
    if (updated.count === 0) return { outcome: "conflict" as const, status: job.status };
    await adminAudit(tx, adminId, "reel.retry", id, { previousStatus: job.status });
    return {
      outcome: "ok" as const,
      render: await tx.reelRender.findUniqueOrThrow({ where: { id } }),
    };
  });
}

/** Cancels a QUEUED or RENDERING job. A worker still rendering it will find it stale. */
export async function cancelRender(
  deps: Pick<ReelDeps, "db" | "now">,
  adminId: string,
  id: string
): Promise<AdminReelResult> {
  return deps.db.$transaction(async (tx) => {
    const job = await tx.reelRender.findUnique({ where: { id } });
    if (!job) return { outcome: "not_found" as const };
    const updated = await tx.reelRender.updateMany({
      where: { id, status: { in: ["QUEUED", "RENDERING"] } },
      data: { status: "CANCELLED", leaseUntil: null, failureReason: "cancelled_by_admin" },
    });
    if (updated.count === 0) return { outcome: "conflict" as const, status: job.status };
    await adminAudit(tx, adminId, "reel.cancel", id, { previousStatus: job.status });
    return {
      outcome: "ok" as const,
      render: await tx.reelRender.findUniqueOrThrow({ where: { id } }),
    };
  });
}

// --- Retention -----------------------------------------------------------------

/**
 * Retention (ADR-031), run by the daily cron:
 * - videos of hidden characters are deleted at once;
 * - unpublished videos are deleted 30 days after rendering;
 * - FAILED/CANCELLED jobs (no file) are deleted after 30 days, EXPIRED rows after 180.
 * A file is deleted before its row is marked EXPIRED; a storage error leaves the row
 * for the next run, so no file is ever orphaned silently.
 */
export async function cleanupRenders(deps: {
  db: PrismaClient;
  now: () => Date;
  store: VideoStore | null;
}) {
  const now = deps.now();
  const due = await deps.db.reelRender.findMany({
    where: {
      status: "SUCCEEDED",
      // Never while the video is still under review or being published (Phase 13).
      AND: [
        {
          OR: [
            { publication: null },
            { publication: { status: { in: ["PUBLISHED", "REJECTED", "FAILED", "CANCELLED"] } } },
          ],
        },
      ],
      OR: [
        { character: { hiddenAt: { not: null } } },
        { renderedAt: { lte: new Date(now.getTime() - UNPUBLISHED_VIDEO_RETENTION_MS) } },
      ],
    },
    select: { id: true, storageKey: true },
    take: 200,
  });
  let expired = 0;
  let storageErrors = 0;
  for (const render of due) {
    if (!deps.store) break; // can't delete files without a store: leave for later
    try {
      if (render.storageKey) await deps.store.delete(render.storageKey);
    } catch {
      storageErrors++;
      continue;
    }
    const done = await deps.db.reelRender.updateMany({
      where: { id: render.id, status: "SUCCEEDED" },
      data: {
        status: "EXPIRED",
        eligible: false,
        storageKey: null,
        videoUrl: null,
        expiredAt: now,
      },
    });
    expired += done.count;
  }
  const cancelled = await deps.db.reelRender.updateMany({
    where: { status: "QUEUED", character: { hiddenAt: { not: null } } },
    data: { status: "CANCELLED", failureReason: "character_hidden" },
  });
  const deleted = await deps.db.reelRender.deleteMany({
    where: {
      // A render with a publication record is kept as its history.
      publication: null,
      OR: [
        {
          status: { in: ["FAILED", "CANCELLED"] },
          updatedAt: { lte: new Date(now.getTime() - FAILED_JOB_RETENTION_MS) },
        },
        {
          status: "EXPIRED",
          expiredAt: { lte: new Date(now.getTime() - EXPIRED_JOB_RETENTION_MS) },
        },
      ],
    },
  });
  if (storageErrors > 0) logWarning("reel_cleanup_storage_errors", { count: storageErrors });
  return { expired, cancelled: cancelled.count, deleted: deleted.count, storageErrors };
}

// --- Read models (admin) ---------------------------------------------------------

export async function renderSummary(db: PrismaClient) {
  const groups = await db.reelRender.groupBy({ by: ["status"], _count: { _all: true } });
  return Object.fromEntries(groups.map((g) => [g.status, g._count._all])) as Partial<
    Record<ReelRender["status"], number>
  >;
}
