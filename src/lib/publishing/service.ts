import {
  Prisma,
  type PrismaClient,
  type Publication,
  type PublishingMode,
  type PublishingSettings,
} from "@prisma/client";
import {
  AUTO_PUBLISH_CONFIRMATION,
  AUTO_RENDER_WINDOW_MS,
  DAILY_LIMIT_DELAY_MS,
  MAX_UPLOAD_ATTEMPTS,
  POLL_INTERVAL_MS,
  PROCESSING_TIMEOUT_MS,
  PUBLISH_LEASE_MS,
  RATE_LIMIT_DELAY_MS,
  REVIEW_QUEUE_FACTOR,
  SELECTION_WEIGHTS,
  SIMILARITY_WINDOW_MS,
} from "@/config/publishing";
import type { InstagramClient, InstagramConfig } from "@/lib/instagram/client";
import { InstagramError } from "@/lib/instagram/client";
import { rulesForVersion } from "@/lib/generation/rules";
import { describeTrait, traitOptionId } from "@/lib/characters/public-view";
import { fromDbAlignment, fromDbPath } from "@/lib/characters/alignment";
import type { ReplayedCharacter } from "@/lib/reels/events";
import { matchingRules } from "@/lib/reels/reactions";
import {
  effectiveThresholds,
  thresholdsSchema,
  type ThresholdOverrides,
} from "@/lib/reels/thresholds";
import type { ReelReactionThresholds } from "@/config/reel-reactions";
import type { ReelScript } from "@/lib/reels/script";
import { requestRender } from "@/lib/reels/service";
import { logError, logWarning, redact } from "@/lib/server/log";
import type { StatId, TraitWheelId } from "@/lib/generation/rules-schema";
import { buildCaption, scoreScript, similaritySignature } from "./selection";
import { ACTIVE_STATUSES, IN_FLIGHT } from "./state";

/**
 * Reel selection and publishing (Phase 13, ADR-032). An independent module: nothing
 * here runs during a visitor's request. Selection runs from a daily cron; the publisher
 * step runs from the worker (or an optional cron). Every Instagram call is preceded by a
 * committed state change, every state change is conditional on the expected state and
 * the step's lease, and a publication is marked PUBLISHED only when Instagram confirms it.
 */

export type PublishDeps = {
  db: PrismaClient;
  now: () => Date;
  /** Null when Instagram isn't configured: selection and review still work. */
  instagram: InstagramClient | null;
  config: InstagramConfig | null;
};

type Tx = Prisma.TransactionClient;

async function audit(
  db: Tx | PrismaClient,
  adminId: string | null,
  action: string,
  targetType: string,
  targetId: string | null,
  details: Prisma.InputJsonValue = {}
) {
  await db.auditEvent.create({
    data: { adminId, action, targetType, targetId, details },
  });
}

// --- Settings ------------------------------------------------------------------

export async function getSettings(db: PrismaClient | Tx): Promise<PublishingSettings> {
  return db.publishingSettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
}

export type SettingsUpdate = {
  mode?: PublishingMode;
  dailyLimit?: number;
  minSelectionScore?: number;
  autoRenderPerDay?: number;
  /** New overrides, or null to restore the defaults. */
  reactionThresholds?: ThresholdOverrides | null;
  confirm?: string;
};

export type SettingsResult =
  | { outcome: "ok"; settings: PublishingSettings }
  | {
      outcome: "refused";
      reason:
        | "confirmation_required"
        | "publishing_disabled"
        | "credentials_unverified"
        | "no_verified_publication"
        | "paused"
        | "invalid_thresholds";
    };

/**
 * Updates the settings (audited). Automatic publishing can be switched on only with the
 * typed confirmation, publishing enabled in the environment, verified credentials, at
 * least one publication already confirmed by Instagram, and publishing not paused.
 * Switching it off, or to MANUAL, needs nothing and takes effect at the next step.
 */
export async function updateSettings(
  deps: PublishDeps,
  adminId: string,
  update: SettingsUpdate
): Promise<SettingsResult> {
  const before = await getSettings(deps.db);
  if (update.mode === "AUTO_PUBLISH" && before.mode !== "AUTO_PUBLISH") {
    if (update.confirm !== AUTO_PUBLISH_CONFIRMATION)
      return { outcome: "refused", reason: "confirmation_required" };
    if (!deps.config?.publishingEnabled)
      return { outcome: "refused", reason: "publishing_disabled" };
    if (!before.credentialsVerifiedAt)
      return { outcome: "refused", reason: "credentials_unverified" };
    if (before.pausedAt) return { outcome: "refused", reason: "paused" };
    if ((await deps.db.publication.count({ where: { status: "PUBLISHED" } })) === 0)
      return { outcome: "refused", reason: "no_verified_publication" };
  }
  if (update.reactionThresholds && !thresholdsSchema.safeParse(update.reactionThresholds).success)
    return { outcome: "refused", reason: "invalid_thresholds" };
  const data = {
    ...(update.reactionThresholds !== undefined
      ? { reactionThresholds: update.reactionThresholds ?? Prisma.DbNull }
      : {}),
    ...(update.mode ? { mode: update.mode } : {}),
    ...(update.dailyLimit !== undefined ? { dailyLimit: update.dailyLimit } : {}),
    ...(update.minSelectionScore !== undefined
      ? { minSelectionScore: update.minSelectionScore }
      : {}),
    ...(update.autoRenderPerDay !== undefined ? { autoRenderPerDay: update.autoRenderPerDay } : {}),
    updatedById: adminId,
  };
  const settings = await deps.db.$transaction(async (tx) => {
    const updated = await tx.publishingSettings.update({ where: { id: 1 }, data });
    // Leaving AUTO_PUBLISH: reels it approved on its own (no admin) and that haven't
    // started uploading go back to review, so no new automatic attempt is made.
    if (before.mode === "AUTO_PUBLISH" && updated.mode !== "AUTO_PUBLISH") {
      const returned = await tx.publication.updateMany({
        where: { status: "APPROVED", approvedById: null },
        data: { status: "PENDING_REVIEW", approvedAt: null, nextAttemptAt: null },
      });
      if (returned.count > 0)
        await audit(tx, adminId, "publication.returned_to_review", "publishing", null, {
          count: returned.count,
        });
    }
    await audit(tx, adminId, "publishing.settings", "publishing", null, {
      before: {
        mode: before.mode,
        dailyLimit: before.dailyLimit,
        minSelectionScore: before.minSelectionScore,
        autoRenderPerDay: before.autoRenderPerDay,
        reactionThresholds: before.reactionThresholds ?? null,
      },
      after: {
        mode: updated.mode,
        dailyLimit: updated.dailyLimit,
        minSelectionScore: updated.minSelectionScore,
        autoRenderPerDay: updated.autoRenderPerDay,
        reactionThresholds: updated.reactionThresholds ?? null,
      },
    });
    return updated;
  });
  return { outcome: "ok", settings };
}

/** Stops all Instagram calls until resumed (audited). An admin or the publisher can pause. */
export async function pausePublishing(
  db: PrismaClient,
  adminId: string | null,
  reason: string,
  now: Date
) {
  await getSettings(db);
  await db.$transaction(async (tx) => {
    await tx.publishingSettings.update({
      where: { id: 1 },
      data: { pausedAt: now, pausedReason: reason.slice(0, 200) },
    });
    await audit(tx, adminId, "publishing.pause", "publishing", null, {
      reason: reason.slice(0, 200),
    });
  });
}

export async function resumePublishing(db: PrismaClient, adminId: string) {
  await getSettings(db);
  await db.$transaction(async (tx) => {
    await tx.publishingSettings.update({
      where: { id: 1 },
      data: { pausedAt: null, pausedReason: null },
    });
    await audit(tx, adminId, "publishing.resume", "publishing", null);
  });
}

export type CredentialResult =
  | { outcome: "ok"; username: string; quota: { used: number; total: number } }
  | { outcome: "not_configured" }
  | { outcome: "mismatch" }
  | { outcome: "error"; kind: string };

/** Verifies the token and account with read-only calls (no publishing). Audited. */
export async function checkCredentials(
  deps: PublishDeps,
  adminId: string
): Promise<CredentialResult> {
  if (!deps.instagram || !deps.config) return { outcome: "not_configured" };
  let result: CredentialResult;
  try {
    const me = await deps.instagram.verify();
    if (me.userId !== deps.config.userId) result = { outcome: "mismatch" };
    else
      result = {
        outcome: "ok",
        username: me.username,
        quota: await deps.instagram.publishingQuota(),
      };
  } catch (error) {
    result = {
      outcome: "error",
      kind: error instanceof InstagramError ? error.kind : "transient",
    };
  }
  await getSettings(deps.db);
  await deps.db.$transaction(async (tx) => {
    await tx.publishingSettings.update({
      where: { id: 1 },
      data: { credentialsVerifiedAt: result.outcome === "ok" ? deps.now() : null },
    });
    await audit(tx, adminId, "publishing.credentials_check", "publishing", null, {
      outcome: result.outcome,
      ...(result.outcome === "error" ? { kind: result.kind } : {}),
    });
  });
  return result;
}

// --- Selection -------------------------------------------------------------------

/** Facts for scoring a character before it has a video (no reactions chosen yet). */
function factsFromRow(character: Prisma.CharacterGetPayload<object>): ReplayedCharacter | null {
  try {
    const rules = rulesForVersion(character.rulesVersion);
    const traits = Object.fromEntries(
      rules.traitWheels.map((w) => [
        w.id,
        describeTrait(rules, w.id, traitOptionId(character, w.id as TraitWheelId)),
      ])
    ) as ReplayedCharacter["traits"];
    return {
      characterId: character.id,
      rulesVersion: character.rulesVersion,
      rulesHash: character.rulesHash,
      name: character.name,
      alignment: fromDbAlignment(character.alignment),
      antiheroPath: fromDbPath(character.antiheroPath),
      stats: Object.fromEntries(rules.stats.map((s) => [s, character[s as StatId]])) as Record<
        StatId,
        number
      >,
      traits,
      statTotal: character.statTotal,
      traitBonus: character.traitBonus,
      score: character.score,
      rarity: character.rarity.toLowerCase() as ReplayedCharacter["rarity"],
      reveals: [],
    };
  } catch {
    return null;
  }
}

/** Pre-render score: the script score with the rules this character would trigger. */
export function scoreCharacter(facts: ReplayedCharacter, thresholds?: ReelReactionThresholds) {
  const rules = matchingRules(facts, thresholds);
  return scoreScript({
    rarity: facts.rarity,
    alignment: facts.alignment,
    stats: Object.entries(facts.stats).map(([id, value]) => ({ id, label: id, value })),
    traits: Object.entries(facts.traits).map(([id, t]) => ({
      id,
      label: id,
      value: t.label,
      tier: t.tier,
    })),
    reactionIds: rules.slice(0, 2).map((r) => r.templates[0]!.id),
  });
}

/** Pre-render score for a stored character, or null if its facts can't be read. */
export function scoreCharacterRow(
  character: Prisma.CharacterGetPayload<object>,
  thresholds?: ReelReactionThresholds
) {
  const facts = factsFromRow(character);
  return facts ? scoreCharacter(facts, thresholds) : null;
}

export type SelectionResult = { rendersRequested: number; queued: number; autoApproved: number };

/**
 * Daily selection: requests renders for the best new characters (if enabled), then
 * queues the best rendered reels for review (or approves them, in AUTO_PUBLISH mode).
 * Never queues every character: only those at or above the threshold, within a bounded
 * queue, and never a character that already has a publication of any kind.
 */
export async function runSelection(deps: PublishDeps & { site: string }): Promise<SelectionResult> {
  const now = deps.now();
  const settings = await getSettings(deps.db);
  let rendersRequested = 0;

  if (settings.autoRenderPerDay > 0) {
    const recentAuto = await deps.db.reelRender.count({
      where: { requestedById: null, createdAt: { gte: new Date(now.getTime() - 86_400_000) } },
    });
    let budget = settings.autoRenderPerDay - recentAuto;
    if (budget > 0) {
      const characters = await deps.db.character.findMany({
        where: {
          completedAt: { gte: new Date(now.getTime() - AUTO_RENDER_WINDOW_MS) },
          hiddenAt: null,
          reelRenders: { none: {} },
        },
        orderBy: { completedAt: "desc" },
        take: 300,
      });
      const ranked = characters
        .map((c) => ({ c, facts: factsFromRow(c) }))
        .filter((x): x is { c: typeof x.c; facts: ReplayedCharacter } => x.facts !== null)
        .map((x) => ({
          id: x.c.id,
          score: scoreCharacter(x.facts, effectiveThresholds(settings.reactionThresholds)).score,
        }))
        .filter((x) => x.score >= settings.minSelectionScore)
        .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
      for (const candidate of ranked) {
        if (budget <= 0) break;
        const result = await requestRender(
          { db: deps.db, now: deps.now, site: deps.site },
          { characterId: candidate.id, adminId: null }
        );
        if (result.outcome === "queued" || result.outcome === "requeued") {
          rendersRequested++;
          budget--;
        }
      }
    }
  }

  if (settings.mode === "MANUAL" || settings.dailyLimit === 0)
    return { rendersRequested, queued: 0, autoApproved: 0 };

  const pending = await deps.db.publication.count({
    where: { status: { in: ["PENDING_REVIEW", ...ACTIVE_STATUSES] } },
  });
  let capacity = settings.dailyLimit * REVIEW_QUEUE_FACTOR - pending;
  if (capacity <= 0) return { rendersRequested, queued: 0, autoApproved: 0 };

  const renders = await deps.db.reelRender.findMany({
    where: {
      status: "SUCCEEDED",
      eligible: true,
      // Instagram fetches the video by URL: only publicly stored (Blob) videos qualify.
      videoUrl: { startsWith: "https://" },
      publication: null,
      character: { hiddenAt: null, publications: { none: {} } },
    },
    orderBy: [{ renderedAt: "asc" }, { id: "asc" }],
    take: 500,
  });
  const recent = await deps.db.publication.findMany({
    where: { createdAt: { gte: new Date(now.getTime() - SIMILARITY_WINDOW_MS) } },
    select: { render: { select: { script: true } } },
  });
  const recentSignatures = new Set(
    recent.map((p) => similaritySignature(p.render.script as unknown as ReelScript))
  );
  const ranked = renders
    .map((render) => {
      const script = render.script as unknown as ReelScript;
      const scored = scoreScript(script, render);
      if (recentSignatures.has(similaritySignature(script))) {
        scored.score = Math.max(0, scored.score + SELECTION_WEIGHTS.similarRecent);
        scored.reasons.push(`${SELECTION_WEIGHTS.similarRecent} similar to a recent reel`);
      }
      return { render, script, ...scored };
    })
    .filter((x) => x.score >= settings.minSelectionScore)
    .sort((a, b) => b.score - a.score || a.render.id.localeCompare(b.render.id));

  let queued = 0;
  let autoApproved = 0;
  const seenCharacters = new Set<string>();
  for (const candidate of ranked) {
    if (capacity <= 0) break;
    if (seenCharacters.has(candidate.render.characterId)) continue;
    seenCharacters.add(candidate.render.characterId);
    const auto = settings.mode === "AUTO_PUBLISH";
    try {
      await deps.db.$transaction(async (tx) => {
        const created = await tx.publication.create({
          data: {
            renderId: candidate.render.id,
            characterId: candidate.render.characterId,
            status: auto ? "APPROVED" : "PENDING_REVIEW",
            selectionScore: candidate.score,
            selectionReasons: candidate.reasons,
            caption: buildCaption(candidate.script),
            ...(auto ? { approvedAt: now } : {}),
            createdAt: now,
          },
        });
        await audit(
          tx,
          null,
          auto ? "publication.auto_approved" : "publication.queued",
          "publication",
          created.id,
          { characterId: created.characterId, score: candidate.score }
        );
      });
      capacity--;
      if (auto) autoApproved++;
      else queued++;
    } catch (error) {
      // Lost a race to another selection run, or the character already has an active one.
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"))
        throw error;
    }
  }
  return { rendersRequested, queued, autoApproved };
}

// --- Review actions ---------------------------------------------------------------

export type ReviewResult =
  | { outcome: "ok"; publication: Publication }
  | { outcome: "not_found" }
  | {
      outcome: "refused";
      reason: "manual_mode" | "wrong_state" | "duplicate" | "not_publishable" | "busy";
    };

/** An admin puts a rendered reel in the review queue. */
export async function queueRender(
  deps: PublishDeps,
  adminId: string,
  renderId: string
): Promise<ReviewResult> {
  const settings = await getSettings(deps.db);
  if (settings.mode === "MANUAL") return { outcome: "refused", reason: "manual_mode" };
  const render = await deps.db.reelRender.findUnique({
    where: { id: renderId },
    include: { character: { select: { hiddenAt: true } }, publication: true },
  });
  if (!render) return { outcome: "not_found" };
  if (render.publication) return { outcome: "refused", reason: "duplicate" };
  if (
    render.status !== "SUCCEEDED" ||
    !render.eligible ||
    render.character.hiddenAt ||
    !render.videoUrl?.startsWith("https://")
  )
    return { outcome: "refused", reason: "not_publishable" };
  const published = await deps.db.publication.count({
    where: { characterId: render.characterId, status: { in: ["PUBLISHED", ...ACTIVE_STATUSES] } },
  });
  if (published > 0) return { outcome: "refused", reason: "duplicate" };
  const script = render.script as unknown as ReelScript;
  const scored = scoreScript(script, render);
  try {
    const publication = await deps.db.$transaction(async (tx) => {
      const created = await tx.publication.create({
        data: {
          renderId,
          characterId: render.characterId,
          selectionScore: scored.score,
          selectionReasons: ["queued by an admin", ...scored.reasons],
          caption: buildCaption(script),
          createdAt: deps.now(),
        },
      });
      await audit(tx, adminId, "publication.queue", "publication", created.id, {
        renderId,
        characterId: render.characterId,
      });
      return created;
    });
    return { outcome: "ok", publication };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
      return { outcome: "refused", reason: "duplicate" };
    throw error;
  }
}

async function review(
  deps: PublishDeps,
  adminId: string,
  id: string,
  action: "approve" | "reject" | "cancel" | "retry"
): Promise<ReviewResult> {
  const now = deps.now();
  const publication = await deps.db.publication.findUnique({
    where: { id },
    include: { render: { include: { character: { select: { hiddenAt: true } } } } },
  });
  if (!publication) return { outcome: "not_found" };
  const settings = await getSettings(deps.db);
  if ((action === "approve" || action === "retry") && settings.mode === "MANUAL")
    return { outcome: "refused", reason: "manual_mode" };

  const from: Record<typeof action, Publication["status"][]> = {
    approve: ["PENDING_REVIEW"],
    reject: ["PENDING_REVIEW"],
    cancel: ["PENDING_REVIEW", "APPROVED", "UPLOAD_PENDING", "PROCESSING"],
    retry: ["FAILED"],
  };
  if (!from[action].includes(publication.status))
    return { outcome: "refused", reason: "wrong_state" };
  if (action === "approve" || action === "retry") {
    const r = publication.render;
    if (
      r.status !== "SUCCEEDED" ||
      !r.eligible ||
      r.character.hiddenAt ||
      !r.videoUrl?.startsWith("https://")
    )
      return { outcome: "refused", reason: "not_publishable" };
  }
  // The publisher holds a lease while it talks to Instagram; cancelling then could
  // record CANCELLED for a post that is in fact going live.
  if (action === "cancel" && publication.leaseUntil && publication.leaseUntil > now)
    return { outcome: "refused", reason: "busy" };

  const data: Prisma.PublicationUpdateManyMutationInput =
    action === "approve"
      ? { status: "APPROVED", approvedById: adminId, approvedAt: now, reviewedAt: now }
      : action === "reject"
        ? { status: "REJECTED", reviewedAt: now }
        : action === "cancel"
          ? { status: "CANCELLED", nextAttemptAt: null }
          : {
              status: "APPROVED",
              attempts: 0,
              containerId: null,
              containerAt: null,
              nextAttemptAt: null,
              approvedById: adminId,
              approvedAt: now,
            };
  try {
    return await deps.db.$transaction(async (tx) => {
      const updated = await tx.publication.updateMany({
        where: {
          id,
          status: publication.status,
          OR: [{ leaseUntil: null }, { leaseUntil: { lte: now } }],
        },
        data,
      });
      if (updated.count === 0) return { outcome: "refused" as const, reason: "busy" as const };
      await audit(tx, adminId, `publication.${action}`, "publication", id, {
        previousStatus: publication.status,
      });
      return {
        outcome: "ok" as const,
        publication: await tx.publication.findUniqueOrThrow({ where: { id } }),
      };
    });
  } catch (error) {
    // Approving while the character already has an active or published reel.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
      return { outcome: "refused", reason: "duplicate" };
    throw error;
  }
}

export const approvePublication = (d: PublishDeps, a: string, id: string) =>
  review(d, a, id, "approve");
export const rejectPublication = (d: PublishDeps, a: string, id: string) =>
  review(d, a, id, "reject");
export const cancelPublication = (d: PublishDeps, a: string, id: string) =>
  review(d, a, id, "cancel");
export const retryPublication = (d: PublishDeps, a: string, id: string) =>
  review(d, a, id, "retry");

// --- Publisher ---------------------------------------------------------------------

export type PublishStep =
  | { outcome: "idle"; reason: string }
  | { outcome: "advanced"; id: string; status: Publication["status"] }
  | { outcome: "deferred"; id: string; reason: string }
  | { outcome: "paused"; id: string; reason: string }
  | { outcome: "stale"; id: string };

/** Why the publisher won't call Instagram right now, or null if it may. */
export async function publishingBlocked(deps: PublishDeps): Promise<string | null> {
  const settings = await getSettings(deps.db);
  if (settings.mode === "MANUAL") return "manual_mode";
  if (settings.pausedAt) return "paused";
  if (!deps.config || !deps.instagram) return "not_configured";
  if (!deps.config.publishingEnabled) return "publishing_disabled";
  return null;
}

type Claimed = Prisma.PublicationGetPayload<{
  include: { render: { include: { character: { select: { hiddenAt: true } } } } };
}>;

async function claim(deps: PublishDeps): Promise<{ pub: Claimed; lease: Date } | null> {
  const now = deps.now();
  const due: Prisma.PublicationWhereInput = {
    status: { in: ACTIVE_STATUSES },
    AND: [
      { OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }] },
      { OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }] },
    ],
  };
  for (let skip = 0; skip < 10; skip++) {
    const candidate = await deps.db.publication.findFirst({
      where: due,
      orderBy: [{ approvedAt: "asc" }, { id: "asc" }],
      select: { id: true },
      skip,
    });
    if (!candidate) return null;
    const lease = new Date(now.getTime() + PUBLISH_LEASE_MS);
    const claimed = await deps.db.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "Publication" WHERE id = ${candidate.id}::uuid FOR UPDATE SKIP LOCKED`;
      if (locked.length === 0) return null;
      const updated = await tx.publication.updateMany({
        where: { id: candidate.id, ...due },
        data: { leaseUntil: lease },
      });
      if (updated.count === 0) return null;
      return tx.publication.findUniqueOrThrow({
        where: { id: candidate.id },
        include: { render: { include: { character: { select: { hiddenAt: true } } } } },
      });
    });
    if (claimed) return { pub: claimed, lease };
  }
  return null;
}

/**
 * Advances one publication by one step. Safe to run from several workers at once.
 * Returns what happened; never throws for Instagram errors.
 */
export async function processNextPublication(deps: PublishDeps): Promise<PublishStep> {
  const blocked = await publishingBlocked(deps);
  if (blocked) return { outcome: "idle", reason: blocked };
  const claimed = await claim(deps);
  if (!claimed) return { outcome: "idle", reason: "nothing_due" };
  const { pub, lease } = claimed;
  const instagram = deps.instagram!;
  const now = deps.now();
  let status = pub.status;
  let attempts = pub.attempts;

  /** Conditional on the expected state and our lease; releases the lease unless kept. */
  const save = async (
    data: Prisma.PublicationUpdateManyMutationInput,
    options: { keepLease?: boolean; audit?: string; details?: Prisma.InputJsonValue } = {}
  ) => {
    const ok = await deps.db.$transaction(async (tx) => {
      const updated = await tx.publication.updateMany({
        where: { id: pub.id, status, leaseUntil: lease },
        data: { ...data, ...(options.keepLease ? {} : { leaseUntil: null }) },
      });
      if (updated.count === 1 && options.audit)
        await audit(tx, null, options.audit, "publication", pub.id, options.details ?? {});
      return updated.count === 1;
    });
    if (ok && data.status) status = data.status as Publication["status"];
    return ok;
  };
  const stale = (): PublishStep => ({ outcome: "stale", id: pub.id });
  const advanced = (): PublishStep => ({ outcome: "advanced", id: pub.id, status });

  const newContainer = async (reason: string): Promise<PublishStep> => {
    if (attempts >= MAX_UPLOAD_ATTEMPTS) {
      if (
        !(await save(
          { status: "FAILED", lastError: reason, nextAttemptAt: null },
          { audit: "publication.failed", details: { reason } }
        ))
      )
        return stale();
      return advanced();
    }
    if (
      !(await save({
        status: "UPLOAD_PENDING",
        containerId: null,
        containerAt: null,
        nextAttemptAt: now,
        lastError: reason,
      }))
    )
      return stale();
    return advanced();
  };

  const onError = async (
    error: unknown,
    stage: "quota" | "create" | "status" | "publish"
  ): Promise<PublishStep> => {
    if (!(error instanceof InstagramError)) {
      logError("publish_step_error", { stage }, error);
      if (
        !(await save({
          lastError: redact(String((error as Error)?.message ?? error)).slice(0, 200),
          nextAttemptAt: new Date(now.getTime() + 5 * 60_000),
        }))
      )
        return stale();
      return { outcome: "deferred", id: pub.id, reason: "internal_error" };
    }
    const lastError = redact(error.message).slice(0, 200);
    logWarning("publish_instagram_error", { stage, kind: error.kind, code: error.code ?? 0 });
    switch (error.kind) {
      case "auth":
      case "permission":
        await save({ lastError, nextAttemptAt: null });
        await pausePublishing(deps.db, null, `instagram_${error.kind}: ${lastError}`, now);
        return { outcome: "paused", id: pub.id, reason: error.kind };
      case "rate_limit":
        await save({
          lastError,
          nextAttemptAt: new Date(
            now.getTime() + (error.subcode === 2207042 ? DAILY_LIMIT_DELAY_MS : RATE_LIMIT_DELAY_MS)
          ),
        });
        return { outcome: "deferred", id: pub.id, reason: "rate_limited" };
      case "not_ready":
        await save({ lastError, nextAttemptAt: new Date(now.getTime() + POLL_INTERVAL_MS) });
        return { outcome: "deferred", id: pub.id, reason: "not_ready" };
      case "container":
        return newContainer(lastError);
      case "media":
        if (
          !(await save(
            { status: "FAILED", lastError, nextAttemptAt: null },
            { audit: "publication.failed", details: { reason: lastError } }
          ))
        )
          return stale();
        return advanced();
      case "transient":
        // A lost publish response may still have published: stay in PROCESSING and let
        // the next poll read the container's status (a container publishes only once).
        await save({
          lastError,
          nextAttemptAt: new Date(
            now.getTime() +
              POLL_INTERVAL_MS * (stage === "publish" ? 1 : 2 ** Math.min(attempts, 4))
          ),
        });
        return { outcome: "deferred", id: pub.id, reason: "transient" };
    }
  };

  // Never publish a video that is no longer publishable.
  const render = pub.render;
  if (
    render.status !== "SUCCEEDED" ||
    !render.eligible ||
    render.character.hiddenAt ||
    !render.videoUrl?.startsWith("https://")
  ) {
    const reason = render.character.hiddenAt
      ? "character_hidden"
      : !render.videoUrl?.startsWith("https://")
        ? "video_not_public"
        : "video_not_publishable";
    if (
      !(await save(
        { status: "CANCELLED", lastError: reason, nextAttemptAt: null },
        { audit: "publication.cancelled", details: { reason } }
      ))
    )
      return stale();
    return advanced();
  }

  if (status === "APPROVED") {
    const settings = await getSettings(deps.db);
    const dayAgo = new Date(now.getTime() - 86_400_000);
    const [publishedToday, inFlight] = await Promise.all([
      deps.db.publication.findMany({
        where: { status: "PUBLISHED", publishedAt: { gt: dayAgo } },
        orderBy: { publishedAt: "asc" },
        select: { publishedAt: true },
      }),
      deps.db.publication.count({ where: { status: { in: IN_FLIGHT }, id: { not: pub.id } } }),
    ]);
    if (publishedToday.length + inFlight >= settings.dailyLimit) {
      const next = publishedToday[0]?.publishedAt
        ? new Date(publishedToday[0].publishedAt.getTime() + 86_400_000)
        : new Date(now.getTime() + RATE_LIMIT_DELAY_MS);
      if (!(await save({ nextAttemptAt: next }))) return stale();
      return { outcome: "deferred", id: pub.id, reason: "daily_limit" };
    }
    try {
      const quota = await instagram.publishingQuota();
      if (quota.used >= quota.total) {
        if (!(await save({ nextAttemptAt: new Date(now.getTime() + DAILY_LIMIT_DELAY_MS) })))
          return stale();
        return { outcome: "deferred", id: pub.id, reason: "instagram_quota" };
      }
    } catch (error) {
      return onError(error, "quota");
    }
    attempts += 1;
    if (!(await save({ status: "UPLOAD_PENDING", attempts, lastError: null }, { keepLease: true })))
      return stale();
  }

  if (status === "UPLOAD_PENDING") {
    if (pub.status === "UPLOAD_PENDING") {
      // Re-entering after a failed container: this is another attempt.
      attempts += 1;
      if (!(await save({ attempts }, { keepLease: true }))) return stale();
    }
    if (attempts > MAX_UPLOAD_ATTEMPTS) return newContainer("upload attempts exhausted");
    let containerId: string;
    try {
      containerId = await instagram.createReelContainer({
        videoUrl: render.videoUrl!,
        caption: pub.caption,
      });
    } catch (error) {
      return onError(error, "create");
    }
    if (
      !(await save({
        status: "PROCESSING",
        containerId,
        containerAt: now,
        nextAttemptAt: new Date(now.getTime() + POLL_INTERVAL_MS),
      }))
    )
      return stale();
    return advanced();
  }

  if (status === "PROCESSING") {
    let containerStatus;
    try {
      containerStatus = await instagram.containerStatus(pub.containerId!);
    } catch (error) {
      return onError(error, "status");
    }
    if (containerStatus === "IN_PROGRESS") {
      if (now.getTime() - (pub.containerAt?.getTime() ?? now.getTime()) > PROCESSING_TIMEOUT_MS)
        return newContainer("processing_timeout");
      if (!(await save({ nextAttemptAt: new Date(now.getTime() + POLL_INTERVAL_MS) })))
        return stale();
      return { outcome: "deferred", id: pub.id, reason: "processing" };
    }
    if (containerStatus === "ERROR" || containerStatus === "EXPIRED")
      return newContainer(`container_${containerStatus.toLowerCase()}`);
    if (containerStatus === "PUBLISHED") {
      // Instagram confirms the container was published (our earlier response was lost).
      if (
        !(await save(
          {
            status: "PUBLISHED",
            publishedAt: now,
            nextAttemptAt: null,
            lastError: "confirmed by container status; media id not returned",
          },
          { audit: "publication.published", details: { confirmedBy: "container_status" } }
        ))
      )
        return stale();
      return advanced();
    }
    // FINISHED: the video is ready. Publish exactly this container.
    let mediaId: string;
    try {
      mediaId = await instagram.publish(pub.containerId!);
    } catch (error) {
      return onError(error, "publish");
    }
    const permalink = await instagram.permalink(mediaId);
    if (
      !(await save(
        {
          status: "PUBLISHED",
          mediaId,
          permalink,
          publishedAt: now,
          nextAttemptAt: null,
          lastError: null,
        },
        { audit: "publication.published", details: { mediaId } }
      ))
    ) {
      // Published on Instagram but our lease was lost (or someone cancelled meanwhile):
      // the post is live, so record it as published. Accuracy wins over the state chart.
      logWarning("publish_recorded_after_lease_loss", { publicationId: pub.id });
      await deps.db.publication.updateMany({
        where: { id: pub.id, status: { in: [...ACTIVE_STATUSES, "CANCELLED"] } },
        data: { status: "PUBLISHED", mediaId, permalink, publishedAt: now, leaseUntil: null },
      });
      return { outcome: "advanced", id: pub.id, status: "PUBLISHED" };
    }
    return advanced();
  }
  return stale();
}

// --- Read models -------------------------------------------------------------------

export async function publicationSummary(db: PrismaClient) {
  const groups = await db.publication.groupBy({ by: ["status"], _count: { _all: true } });
  return Object.fromEntries(groups.map((g) => [g.status, g._count._all])) as Partial<
    Record<Publication["status"], number>
  >;
}
