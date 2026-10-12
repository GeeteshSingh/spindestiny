import { randomUUID } from "node:crypto";
import { Prisma, type Character, type GenerationSession, type PrismaClient } from "@prisma/client";
import { toDbAlignment, toDbPath, type AntiheroPathId } from "@/lib/characters/alignment";
import { generateCharacter } from "@/lib/generation/generate";
import { rulesForVersion } from "@/lib/generation/rules";
import type { RandomSource } from "@/lib/generation/random";
import type { GameRules } from "@/lib/generation/rules-schema";
import { admit, type LimitDecision, type LimitWindow } from "@/lib/rate-limit/limiter";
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
  awaitingChoice,
  revealOrder,
  toSessionView,
  wheelResult,
  type SessionView,
  type WheelId,
  type WheelResult,
} from "./view";
import { logError } from "@/lib/server/log";
import {
  appendEvents,
  characterRevealedEvent,
  pathEvent,
  revealEvent,
  startedEvent,
  EVENT_VERSION,
} from "@/lib/reels/events";

export type SessionAttribution = {
  source: string;
  medium: string;
  campaign: string | null;
  country: string | null;
};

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
  /** Rules for new characters. Existing characters use their own `rulesVersion`. */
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
  | { outcome: "out_of_order" }
  | { outcome: "not_found" }
  | { outcome: "expired" }
  | { outcome: "rate_limited"; retryAfterSeconds: number };

export type CompleteResult =
  | { outcome: "ok"; view: SessionView }
  | { outcome: "not_found" }
  | { outcome: "expired" }
  | { outcome: "rate_limited"; retryAfterSeconds: number };

export type ChoiceResult =
  | { outcome: "ok"; view: SessionView }
  | { outcome: "choice_locked" }
  | { outcome: "choice_unavailable" }
  | { outcome: "not_found" }
  | { outcome: "expired" }
  | { outcome: "rate_limited"; retryAfterSeconds: number };

/**
 * The rules a character was generated with. Unfinished sessions keep their original
 * version (ADR-026): a v1 session started before rules v2 finishes under v1.
 */
function rulesOf(deps: ServiceDeps, character: Character): GameRules {
  return character.rulesVersion === deps.rules.version
    ? deps.rules
    : rulesForVersion(character.rulesVersion);
}

function isPastExpiry(session: GenerationSession, now: Date) {
  return now.getTime() >= session.expiresAt.getTime();
}

function view(deps: ServiceDeps, session: SessionWithCharacter): SessionView {
  if (!session.character) throw new Error("Session has no character");
  return toSessionView(rulesOf(deps, session.character), session, session.character);
}

/**
 * Atomic rate-limit admission (check and record in one store operation).
 * Rate limiting is an abuse brake, not a security boundary: if the store is
 * unavailable (e.g. Upstash outage), requests are allowed and the failure is logged.
 */
async function guardedAdmit(
  deps: ServiceDeps,
  bucket: string,
  windows: LimitWindow[],
  member: string
): Promise<LimitDecision> {
  try {
    return await admit(deps.rateLimitStore, bucket, windows, member, deps.now().getTime());
  } catch (error) {
    logError("rate_limit_store_error", {}, error);
    return { allowed: true };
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
  input: {
    cookieToken?: string;
    idempotencyKey: string;
    ip: string;
    /** Owner analytics (ADR-035): stored with a new session only; never affects the game. */
    attribution?: SessionAttribution | null;
    /** Validated display name (ADR-036), stored with a new character only. */
    playerName?: string | null;
  }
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
  // Admission records the idempotency key immediately (so concurrent requests can't
  // overshoot). Retries with the same key are counted once; a creation that later fails
  // with a database error still uses its slot until the window ends.
  const decision = await guardedAdmit(deps, bucket, windows, keyHash);
  if (!decision.allowed)
    return { outcome: "rate_limited", retryAfterSeconds: decision.retryAfterSeconds };

  const now = deps.now();
  const expiresAt = new Date(now.getTime() + RESUME_WINDOW_MS);
  const generated = generateCharacter(deps.rules, deps.rng);

  for (let attempt = 0; attempt < MAX_ID_ATTEMPTS; attempt++) {
    const characterId = generatePublicId(deps.rng);
    const started = startedEvent(generated.name, generated.rulesHash);
    try {
      const session = await deps.db.generationSession.create({
        data: {
          tokenHash: hashToken(token),
          idempotencyKey: keyHash,
          createdAt: now,
          expiresAt,
          ...(input.attribution ?? {}),
          // First authoritative event (Phase 12), written atomically with the session.
          events: {
            create: {
              seq: 1,
              type: started.type,
              version: EVENT_VERSION,
              offsetMs: BigInt(0),
              outcome: started.outcome,
              characterId,
              rulesVersion: generated.rulesVersion,
              dedupeKey: started.dedupeKey,
              createdAt: now,
            },
          },
          character: {
            create: {
              id: characterId,
              name: generated.name,
              playerName: input.playerName ?? null,
              alignment: toDbAlignment(generated.alignment),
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

type Rejection = "out_of_order" | "choice_locked" | "choice_unavailable";
type Rejected =
  { outcome: "out_of_order" } | { outcome: "choice_locked" } | { outcome: "choice_unavailable" };
const rejected = (reason: Rejection) => ({ outcome: reason }) as Rejected;

type Mutation = (
  revealed: string[],
  character: Character,
  rules: GameRules
) => { revealed: string[]; antiheroPath?: AntiheroPathId } | { reject: Rejection };

/**
 * Locks the session row, applies `mutate` (new revealed list and, for Antiheroes, the
 * chosen path), and completes the character once every wheel is revealed and no choice
 * is pending. Serialised per session by FOR UPDATE, so concurrent requests can't
 * double-complete, lose a reveal or record two different choices.
 */
async function mutateSession(
  deps: ServiceDeps,
  token: string | undefined,
  mutate: Mutation
): Promise<
  | { outcome: "ok"; session: SessionWithCharacter }
  | Rejected
  | { outcome: "not_found" }
  | { outcome: "expired" }
  | { outcome: "rate_limited"; retryAfterSeconds: number }
> {
  const found = await findByToken(deps, token);
  if (!found) return { outcome: "not_found" };

  const bucket = `reveal:${found.id}`;
  const windows = [{ limit: deps.config.rateLimits.revealsPerMinute, windowMs: MINUTE_MS }];
  const decision = await guardedAdmit(deps, bucket, windows, randomUUID());
  if (!decision.allowed)
    return { outcome: "rate_limited", retryAfterSeconds: decision.retryAfterSeconds };

  if (found.status === "EXPIRED") return { outcome: "expired" };

  const now = deps.now();
  return deps.db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "GenerationSession" WHERE id = ${found.id}::uuid FOR UPDATE`;
    const session = await tx.generationSession.findUniqueOrThrow({
      where: { id: found.id },
      include: { character: true },
    });
    if (session.status === "COMPLETED") {
      // Still answer choice requests for what was recorded (idempotent replay / conflict).
      const replay = mutate(
        session.revealed,
        session.character!,
        rulesOf(deps, session.character!)
      );
      if ("reject" in replay && replay.reject !== "out_of_order") return rejected(replay.reject);
      return { outcome: "ok" as const, session };
    }
    if (session.status === "EXPIRED" || isPastExpiry(session, now)) {
      await tx.generationSession.update({ where: { id: session.id }, data: { status: "EXPIRED" } });
      return { outcome: "expired" as const };
    }

    const character = session.character!;
    const rules = rulesOf(deps, character);
    const change = mutate(session.revealed, character, rules);
    if ("reject" in change) return rejected(change.reject);
    const { revealed } = change;
    const path = change.antiheroPath ? toDbPath(change.antiheroPath) : character.antiheroPath;
    const allRevealed = allWheelIds(rules).every((id) => revealed.includes(id));
    const complete =
      allRevealed && !awaitingChoice(rules, revealed, { ...character, antiheroPath: path });

    // Authoritative event log (Phase 12): one event per new fact, same transaction.
    const events = revealed
      .filter((id) => !session.revealed.includes(id))
      .map((id) => revealEvent(rules, character, id as WheelId));
    if (path !== character.antiheroPath && change.antiheroPath)
      events.push(pathEvent(change.antiheroPath));
    if (complete)
      events.push(
        characterRevealedEvent(rules, { ...character, antiheroPath: path, completedAt: now })
      );
    await appendEvents(tx, session, character, now, events);

    if (complete) {
      const updated = await tx.generationSession.update({
        where: { id: session.id },
        data: {
          revealed,
          status: "COMPLETED",
          completedAt: now,
          character: { update: { completedAt: now, antiheroPath: path } },
        },
        include: { character: true },
      });
      return { outcome: "ok" as const, session: updated };
    }
    if (revealed.length === session.revealed.length && path === character.antiheroPath)
      return { outcome: "ok" as const, session };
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
  const result = await mutateSession(deps, token, (revealed, _character, rules) => {
    if (revealed.includes(wheel)) return { revealed }; // repeat: same stored value
    // Rules v2+: strict reveal order, alignment last (ADR-026). v1 sessions keep their
    // original any-order behaviour.
    if (rules.version >= 2) {
      const order = revealOrder(rules);
      if (order.slice(0, order.indexOf(wheel)).some((id) => !revealed.includes(id)))
        return { reject: "out_of_order" };
    }
    return { revealed: [...revealed, wheel] };
  });
  if (result.outcome === "choice_locked" || result.outcome === "choice_unavailable")
    throw new Error("A reveal never records a choice"); // the mutation above can't return these
  if (result.outcome !== "ok") return result;
  const character = result.session.character!;
  return {
    outcome: "ok",
    view: view(deps, result.session),
    result: wheelResult(rulesOf(deps, character), character, wheel),
  };
}

/**
 * Reveals every remaining wheel in reveal order ("Skip to the end") and completes the
 * character, unless an Antihero still has to choose a path.
 */
export async function completeSession(
  deps: ServiceDeps,
  token: string | undefined
): Promise<CompleteResult> {
  const result = await mutateSession(deps, token, (revealed, _character, rules) => ({
    revealed: [...revealed, ...revealOrder(rules).filter((id) => !revealed.includes(id))],
  }));
  if (result.outcome === "ok") return { outcome: "ok", view: view(deps, result.session) };
  if (
    "retryAfterSeconds" in result ||
    result.outcome === "not_found" ||
    result.outcome === "expired"
  )
    return result;
  throw new Error("Skipping to the end never rejects"); // the mutation above can't
}

/**
 * Records an Antihero's path and completes the character (ADR-026). Permanent:
 * repeating the recorded path is idempotent, a different path is rejected.
 * Only for Antiheroes whose wheels are all revealed.
 */
export async function chooseAntiheroPath(
  deps: ServiceDeps,
  token: string | undefined,
  path: AntiheroPathId
): Promise<ChoiceResult> {
  const result = await mutateSession(deps, token, (revealed, character, rules) => {
    if (character.alignment !== "ANTIHERO") return { reject: "choice_unavailable" };
    if (character.antiheroPath !== null)
      return character.antiheroPath === toDbPath(path) ? { revealed } : { reject: "choice_locked" };
    if (!allWheelIds(rules).every((id) => revealed.includes(id)))
      return { reject: "choice_unavailable" };
    return { revealed, antiheroPath: path };
  });
  if (result.outcome === "ok") return { outcome: "ok", view: view(deps, result.session) };
  if (result.outcome === "out_of_order") return { outcome: "choice_unavailable" };
  return result;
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
