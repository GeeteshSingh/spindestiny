import { randomUUID } from "node:crypto";
import { Prisma, type Character, type GenerationSession, type PrismaClient } from "@prisma/client";
import { generateCharacter } from "@/lib/generation/generate";
import type { RandomSource } from "@/lib/generation/random";
import type { GameRules } from "@/lib/generation/rules-schema";
import {
  checkLimits,
  recordHit,
  type LimitDecision,
  type LimitWindow,
} from "@/lib/rate-limit/limiter";
import type { RateLimitStore } from "@/lib/rate-limit/store";
import type { ServerConfig } from "@/lib/server/config";
import {
  deriveSessionToken,
  generatePublicId,
  hashIdempotencyKey,
  hashIp,
  hashToken,
} from "./crypto";
import {
  allWheelIds,
  toSessionView,
  wheelResult,
  type SessionView,
  type WheelId,
  type WheelResult,
} from "./view";

export const RESUME_WINDOW_MS = 7 * 24 * 60 * 60 * 1000; // approved: 7 days
export const RETENTION_AFTER_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000; // approved: 30 days
const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
const MAX_ID_ATTEMPTS = 3;

export type ServiceDeps = {
  db: PrismaClient;
  config: ServerConfig;
  rateLimitStore: RateLimitStore;
  now: () => Date;
  rng: RandomSource;
  rules: GameRules;
};

type SessionWithCharacter = GenerationSession & { character: Character | null };

export type StartResult =
  | {
      outcome: "created" | "resumed" | "replayed";
      token: string;
      view: SessionView;
      expiresAt: Date;
    }
  | { outcome: "rate_limited"; retryAfterSeconds: number };

export type RevealResult =
  | { outcome: "ok"; view: SessionView; result: WheelResult }
  | { outcome: "not_found" }
  | { outcome: "expired" }
  | { outcome: "rate_limited"; retryAfterSeconds: number };

export type CompleteResult =
  | { outcome: "ok"; view: SessionView }
  | { outcome: "not_found" }
  | { outcome: "expired" }
  | { outcome: "rate_limited"; retryAfterSeconds: number };

function isPastExpiry(session: GenerationSession, now: Date) {
  return now.getTime() >= session.expiresAt.getTime();
}

function view(deps: ServiceDeps, session: SessionWithCharacter): SessionView {
  if (!session.character) throw new Error("Session has no character");
  return toSessionView(deps.rules, session, session.character);
}

/**
 * Rate limiting is an abuse brake, not a security boundary: if the store is
 * unavailable (e.g. Upstash outage), requests are allowed and the failure is logged.
 */
async function guardedCheck(
  deps: ServiceDeps,
  bucket: string,
  windows: LimitWindow[]
): Promise<LimitDecision> {
  try {
    return await checkLimits(deps.rateLimitStore, bucket, windows, deps.now().getTime());
  } catch (error) {
    console.error("rate_limit_store_error", { message: (error as Error).message });
    return { allowed: true };
  }
}

async function guardedRecord(
  deps: ServiceDeps,
  bucket: string,
  windows: LimitWindow[],
  member: string
) {
  try {
    await recordHit(deps.rateLimitStore, bucket, windows, member, deps.now().getTime());
  } catch (error) {
    console.error("rate_limit_store_error", { message: (error as Error).message });
  }
}

/** Marks an open session past its expiry as EXPIRED (idempotent). */
async function applyExpiry(
  deps: ServiceDeps,
  session: SessionWithCharacter
): Promise<SessionWithCharacter> {
  if (session.status !== "OPEN" || !isPastExpiry(session, deps.now())) return session;
  await deps.db.generationSession.updateMany({
    where: { id: session.id, status: "OPEN" },
    data: { status: "EXPIRED" },
  });
  return { ...session, status: "EXPIRED" };
}

async function findByToken(deps: ServiceDeps, token: string | undefined) {
  if (!token) return null;
  const session = await deps.db.generationSession.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { character: true },
  });
  return session ? applyExpiry(deps, session) : null;
}

async function findByIdempotencyKey(deps: ServiceDeps, keyHash: string) {
  const session = await deps.db.generationSession.findUnique({
    where: { idempotencyKey: keyHash },
    include: { character: true },
  });
  return session ? applyExpiry(deps, session) : null;
}

function newSessionWindows(config: ServerConfig): LimitWindow[] {
  return [
    { limit: config.rateLimits.newSessionsPerMinute, windowMs: MINUTE_MS },
    { limit: config.rateLimits.newSessionsPerHour, windowMs: HOUR_MS },
  ];
}

/**
 * Starts a session, or returns the visitor's open one (resume), or the session already
 * created for this idempotency key (replay). Only genuinely new sessions use rate-limit
 * budget. The whole character is generated and stored here; nothing is revealed yet.
 */
export async function startSession(
  deps: ServiceDeps,
  input: { cookieToken?: string; idempotencyKey: string; ip: string }
): Promise<StartResult> {
  const current = await findByToken(deps, input.cookieToken);
  if (current?.status === "OPEN") {
    return {
      outcome: "resumed",
      token: input.cookieToken!,
      view: view(deps, current),
      expiresAt: current.expiresAt,
    };
  }

  const keyHash = hashIdempotencyKey(input.idempotencyKey);
  const token = deriveSessionToken(deps.config.hmacSecret, input.idempotencyKey);
  const replay = async () => {
    const existing = await findByIdempotencyKey(deps, keyHash);
    return existing
      ? ({
          outcome: "replayed",
          token,
          view: view(deps, existing),
          expiresAt: existing.expiresAt,
        } as const)
      : null;
  };

  const replayed = await replay();
  if (replayed) return replayed;

  const bucket = `new-session:${hashIp(deps.config.hmacSecret, input.ip)}`;
  const windows = newSessionWindows(deps.config);
  const decision = await guardedCheck(deps, bucket, windows);
  if (!decision.allowed)
    return { outcome: "rate_limited", retryAfterSeconds: decision.retryAfterSeconds };

  const now = deps.now();
  const expiresAt = new Date(now.getTime() + RESUME_WINDOW_MS);
  const generated = generateCharacter(deps.rules, deps.rng);

  for (let attempt = 0; attempt < MAX_ID_ATTEMPTS; attempt++) {
    try {
      const session = await deps.db.generationSession.create({
        data: {
          tokenHash: hashToken(token),
          idempotencyKey: keyHash,
          createdAt: now,
          expiresAt,
          character: {
            create: {
              id: generatePublicId(deps.rng),
              name: generated.name,
              alignment: generated.alignment === "hero" ? "HERO" : "VILLAIN",
              ...generated.stats,
              powerId: generated.traits.power.optionId,
              abilityId: generated.traits.ability.optionId,
              weaponId: generated.traits.weapon.optionId,
              companionId: generated.traits.companion.optionId,
              statTotal: generated.statTotal,
              traitBonus: generated.traitBonus,
              score: generated.score,
              rarity: generated.rarity.toUpperCase() as Character["rarity"],
              rulesVersion: generated.rulesVersion,
              rulesHash: generated.rulesHash,
              createdAt: now,
            },
          },
        },
        include: { character: true },
      });
      await guardedRecord(deps, bucket, windows, keyHash);
      return { outcome: "created", token, view: view(deps, session), expiresAt };
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002")
        throw error;
      // Lost a race on the idempotency key: return the winner's session.
      const winner = await replay();
      if (winner) return winner;
      // Otherwise a public id collision (~1 in 2^62): retry with a new id.
    }
  }
  throw new Error("Could not allocate a unique character id");
}

export async function getSession(
  deps: ServiceDeps,
  token: string | undefined
): Promise<SessionView | null> {
  const session = await findByToken(deps, token);
  return session ? view(deps, session) : null;
}

/**
 * Locks the session row, applies `reveal` to its revealed list, and completes the
 * character when every wheel is revealed. Serialised per session by FOR UPDATE, so
 * concurrent requests can't double-complete or lose a reveal.
 */
async function mutateRevealed(
  deps: ServiceDeps,
  token: string | undefined,
  reveal: (revealed: string[]) => string[]
): Promise<
  | { outcome: "ok"; session: SessionWithCharacter }
  | { outcome: "not_found" }
  | { outcome: "expired" }
  | { outcome: "rate_limited"; retryAfterSeconds: number }
> {
  const found = await findByToken(deps, token);
  if (!found) return { outcome: "not_found" };

  const bucket = `reveal:${found.id}`;
  const windows = [{ limit: deps.config.rateLimits.revealsPerMinute, windowMs: MINUTE_MS }];
  const decision = await guardedCheck(deps, bucket, windows);
  if (!decision.allowed)
    return { outcome: "rate_limited", retryAfterSeconds: decision.retryAfterSeconds };
  await guardedRecord(deps, bucket, windows, randomUUID());

  if (found.status === "EXPIRED") return { outcome: "expired" };

  const now = deps.now();
  const total = allWheelIds(deps.rules).length;
  return deps.db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "GenerationSession" WHERE id = ${found.id}::uuid FOR UPDATE`;
    const session = await tx.generationSession.findUniqueOrThrow({
      where: { id: found.id },
      include: { character: true },
    });
    if (session.status === "COMPLETED") return { outcome: "ok" as const, session };
    if (session.status === "EXPIRED" || isPastExpiry(session, now)) {
      await tx.generationSession.update({ where: { id: session.id }, data: { status: "EXPIRED" } });
      return { outcome: "expired" as const };
    }

    const revealed = reveal(session.revealed);
    if (revealed.length === total) {
      const updated = await tx.generationSession.update({
        where: { id: session.id },
        data: {
          revealed,
          status: "COMPLETED",
          completedAt: now,
          character: { update: { completedAt: now } },
        },
        include: { character: true },
      });
      return { outcome: "ok" as const, session: updated };
    }
    if (revealed.length === session.revealed.length) return { outcome: "ok" as const, session };
    const updated = await tx.generationSession.update({
      where: { id: session.id },
      data: { revealed },
      include: { character: true },
    });
    return { outcome: "ok" as const, session: updated };
  });
}

export async function revealWheel(
  deps: ServiceDeps,
  token: string | undefined,
  wheel: WheelId
): Promise<RevealResult> {
  const result = await mutateRevealed(deps, token, (revealed) =>
    revealed.includes(wheel) ? revealed : [...revealed, wheel]
  );
  if (result.outcome !== "ok") return result;
  return {
    outcome: "ok",
    view: view(deps, result.session),
    result: wheelResult(deps.rules, result.session.character!, wheel),
  };
}

/** Reveals every remaining wheel (canonical order) and completes the character. */
export async function completeSession(
  deps: ServiceDeps,
  token: string | undefined
): Promise<CompleteResult> {
  const all = allWheelIds(deps.rules);
  const result = await mutateRevealed(deps, token, (revealed) => [
    ...revealed,
    ...all.filter((id) => !revealed.includes(id)),
  ]);
  return result.outcome === "ok" ? { outcome: "ok", view: view(deps, result.session) } : result;
}

/**
 * Retention (approved): open sessions past 7 days become EXPIRED; expired, unfinished
 * sessions are deleted 30 days after expiry, with their characters (FK cascade).
 * Completed characters are never deleted here.
 */
export async function cleanupSessions(db: PrismaClient, now: Date) {
  const expired = await db.generationSession.updateMany({
    where: { status: "OPEN", expiresAt: { lte: now } },
    data: { status: "EXPIRED" },
  });
  const deleted = await db.generationSession.deleteMany({
    where: {
      status: { not: "COMPLETED" },
      completedAt: null,
      expiresAt: { lte: new Date(now.getTime() - RETENTION_AFTER_EXPIRY_MS) },
    },
  });
  return { expired: expired.count, deleted: deleted.count };
}
