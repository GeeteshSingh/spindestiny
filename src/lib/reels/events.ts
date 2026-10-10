import type { Character, Prisma, SpinEvent, SpinEventType } from "@prisma/client";
import { z } from "zod";
import { fromDbAlignment, fromDbPath, type AntiheroPathId } from "@/lib/characters/alignment";
import { describeTrait, traitOptionId } from "@/lib/characters/public-view";
import { rulesHash } from "@/lib/generation/rules-hash";
import {
  ALIGNMENT_IDS,
  RARITY_IDS,
  TIER_IDS,
  type AlignmentId,
  type GameRules,
  type RarityId,
  type StatId,
  type TierId,
  type TraitWheelId,
} from "@/lib/generation/rules-schema";
import { rarityForScore, scoreCharacter } from "@/lib/generation/scoring";
import { allWheelIds, revealOrder, wheelResult, type WheelId } from "@/lib/sessions/view";

/**
 * Authoritative spin events (Phase 12, ADR-031).
 *
 * The server appends an event in the same transaction as each change it makes to a
 * session: the character is generated, a wheel is revealed, an Antihero path is chosen,
 * the character is completed. Reels are rebuilt from this log, never from a screen
 * recording, and `replayEvents` proves that the log recreates the stored character.
 *
 * Payloads hold game facts only: no IP, token, cookie, user agent or other visitor data.
 */

export const EVENT_VERSION = 1;

type Tx = Prisma.TransactionClient;

export type EventDraft = {
  type: SpinEventType;
  dedupeKey: string;
  wheel?: string;
  outcome: Prisma.InputJsonValue;
};

const statOutcome = z.object({
  kind: z.literal("stat"),
  value: z.number().int(),
  band: z.string(),
});
const traitOutcome = z.object({
  kind: z.literal("trait"),
  optionId: z.string(),
  tier: z.enum(TIER_IDS),
});
const alignmentOutcome = z.object({
  kind: z.literal("alignment"),
  alignment: z.enum(ALIGNMENT_IDS),
});
const revealOutcome = z.discriminatedUnion("kind", [statOutcome, traitOutcome, alignmentOutcome]);
const startedOutcome = z.object({ name: z.string(), rulesHash: z.string() });
const pathOutcome = z.object({ path: z.enum(["save", "destroy"]) });
const revealedOutcome = z.object({
  name: z.string(),
  alignment: z.enum(ALIGNMENT_IDS),
  antiheroPath: z.enum(["save", "destroy"]).nullable(),
  stats: z.record(z.string(), z.number().int()),
  traits: z.record(z.string(), z.string()),
  statTotal: z.number().int(),
  traitBonus: z.number().int(),
  score: z.number().int(),
  rarity: z.enum(RARITY_IDS),
  rulesHash: z.string(),
});

// --- Drafts (what the session service records) ------------------------------

export function startedEvent(name: string, hash: string): EventDraft {
  return { type: "GENERATION_STARTED", dedupeKey: "started", outcome: { name, rulesHash: hash } };
}

export function revealEvent(rules: GameRules, character: Character, wheel: WheelId): EventDraft {
  const result = wheelResult(rules, character, wheel);
  const outcome =
    result.kind === "stat"
      ? { kind: "stat", value: result.value, band: result.band }
      : result.kind === "trait"
        ? { kind: "trait", optionId: result.optionId, tier: result.tier }
        : { kind: "alignment", alignment: result.alignment };
  return { type: "ATTRIBUTE_REVEALED", dedupeKey: `reveal:${wheel}`, wheel, outcome };
}

export function pathEvent(path: AntiheroPathId): EventDraft {
  return { type: "ANTIHERO_PATH_CHOSEN", dedupeKey: "path", outcome: { path } };
}

/** The final facts, copied from the stored character at the moment it completes. */
export function characterRevealedEvent(rules: GameRules, character: Character): EventDraft {
  return {
    type: "CHARACTER_REVEALED",
    dedupeKey: "revealed",
    outcome: {
      name: character.name,
      alignment: fromDbAlignment(character.alignment),
      antiheroPath: fromDbPath(character.antiheroPath),
      stats: Object.fromEntries(rules.stats.map((s) => [s, character[s]])),
      traits: Object.fromEntries(
        rules.traitWheels.map((w) => [w.id, traitOptionId(character, w.id)])
      ),
      statTotal: character.statTotal,
      traitBonus: character.traitBonus,
      score: character.score,
      rarity: character.rarity.toLowerCase(),
      rulesHash: character.rulesHash,
    },
  };
}

/**
 * Appends events after the session's last one. The caller must hold the session row
 * lock (`SELECT … FOR UPDATE`), which keeps sequence numbers gap-free and ordered.
 * The unique (session, dedupeKey) index rejects a fact recorded twice.
 */
export async function appendEvents(
  tx: Tx,
  session: { id: string; createdAt: Date },
  character: { id: string; rulesVersion: number },
  now: Date,
  drafts: EventDraft[]
) {
  if (drafts.length === 0) return;
  const last = await tx.spinEvent.aggregate({
    where: { sessionId: session.id },
    _max: { seq: true },
  });
  const start = (last._max.seq ?? 0) + 1;
  const offsetMs = BigInt(Math.max(0, now.getTime() - session.createdAt.getTime()));
  await tx.spinEvent.createMany({
    data: drafts.map((draft, i) => ({
      sessionId: session.id,
      seq: start + i,
      type: draft.type,
      version: EVENT_VERSION,
      offsetMs,
      wheel: draft.wheel ?? null,
      outcome: draft.outcome,
      characterId: character.id,
      rulesVersion: character.rulesVersion,
      dedupeKey: draft.dedupeKey,
      createdAt: now,
    })),
  });
}

/** Locks the session row first; for writers outside the session service (render jobs). */
export async function appendEventsLocked(
  tx: Tx,
  sessionId: string,
  now: Date,
  drafts: EventDraft[]
) {
  await tx.$queryRaw`SELECT id FROM "GenerationSession" WHERE id = ${sessionId}::uuid FOR UPDATE`;
  const session = await tx.generationSession.findUniqueOrThrow({
    where: { id: sessionId },
    include: { character: { select: { id: true, rulesVersion: true } } },
  });
  if (!session.character) throw new Error("Session has no character");
  await appendEvents(tx, session, session.character, now, drafts);
}

// --- Replay -----------------------------------------------------------------

export type ReplayedReveal =
  | { wheel: StatId; kind: "stat"; value: number; band: string }
  | { wheel: TraitWheelId; kind: "trait"; optionId: string; label: string; tier: TierId }
  | { wheel: "alignment"; kind: "alignment"; alignment: AlignmentId };

export type ReplayedCharacter = {
  characterId: string;
  rulesVersion: number;
  rulesHash: string;
  name: string;
  alignment: AlignmentId;
  antiheroPath: AntiheroPathId | null;
  stats: Record<StatId, number>;
  traits: Record<TraitWheelId, { optionId: string; label: string; tier: TierId }>;
  statTotal: number;
  traitBonus: number;
  score: number;
  rarity: RarityId;
  /** Reveals in the order the server recorded them. */
  reveals: ReplayedReveal[];
};

export type ReplayResult =
  { ok: true; character: ReplayedCharacter } | { ok: false; reason: string };

type EventRow = Pick<
  SpinEvent,
  "seq" | "type" | "wheel" | "outcome" | "characterId" | "rulesVersion" | "version"
>;

const GAME_EVENTS: ReadonlySet<SpinEventType> = new Set([
  "GENERATION_STARTED",
  "ATTRIBUTE_REVEALED",
  "ANTIHERO_PATH_CHOSEN",
  "CHARACTER_REVEALED",
]);

/**
 * Rebuilds a character from its event log alone and checks every fact against the
 * rules it was generated with: ordering, values within range, trait tiers, reveal order
 * (rules v2+), the Antihero choice, score and rarity. Fails closed with a reason.
 */
export function replayEvents(
  events: readonly EventRow[],
  rulesFor: (version: number) => GameRules
): ReplayResult {
  const fail = (reason: string): ReplayResult => ({ ok: false, reason });
  if (events.length === 0) return fail("no_events");
  const sorted = [...events].sort((a, b) => a.seq - b.seq);
  if (sorted.some((e, i) => e.seq !== i + 1)) return fail("sequence_gap");
  const first = sorted[0]!;
  if (first.type !== "GENERATION_STARTED") return fail("missing_start");
  if (sorted.some((e) => e.characterId !== first.characterId)) return fail("mixed_characters");
  if (sorted.some((e) => e.rulesVersion !== first.rulesVersion)) return fail("mixed_rules");
  if (sorted.some((e) => e.version !== EVENT_VERSION)) return fail("unknown_event_version");

  let rules: GameRules;
  try {
    rules = rulesFor(first.rulesVersion);
  } catch {
    return fail("unknown_rules_version");
  }
  const started = startedOutcome.safeParse(first.outcome);
  if (!started.success) return fail("invalid_start");
  if (started.data.rulesHash !== rulesHash(rules)) return fail("rules_hash_mismatch");

  const wheels = allWheelIds(rules);
  const order = revealOrder(rules);
  const reveals: ReplayedReveal[] = [];
  const revealed = new Set<string>();
  let path: AntiheroPathId | null = null;
  let final: z.infer<typeof revealedOutcome> | null = null;

  for (const event of sorted.slice(1).filter((e) => GAME_EVENTS.has(e.type))) {
    if (final) return fail("event_after_completion");
    if (event.type === "GENERATION_STARTED") return fail("duplicate_start");
    if (event.type === "ATTRIBUTE_REVEALED") {
      const wheel = event.wheel as WheelId | null;
      if (!wheel || !wheels.includes(wheel)) return fail("unknown_wheel");
      if (revealed.has(wheel)) return fail("duplicate_reveal");
      if (rules.version >= 2 && order.slice(0, order.indexOf(wheel)).some((w) => !revealed.has(w)))
        return fail("out_of_order");
      const parsed = revealOutcome.safeParse(event.outcome);
      if (!parsed.success) return fail("invalid_reveal");
      const outcome = parsed.data;
      if (wheel === "alignment") {
        if (outcome.kind !== "alignment") return fail("invalid_reveal");
        if (!rules.alignments.some((a) => a.id === outcome.alignment))
          return fail("invalid_alignment");
        reveals.push({ wheel, kind: "alignment", alignment: outcome.alignment });
      } else if ((rules.stats as readonly string[]).includes(wheel)) {
        if (outcome.kind !== "stat") return fail("invalid_reveal");
        const band = rules.statBands.find((b) => outcome.value >= b.min && outcome.value <= b.max);
        if (!band || band.id !== outcome.band) return fail("invalid_stat");
        reveals.push({ wheel: wheel as StatId, kind: "stat", value: outcome.value, band: band.id });
      } else {
        if (outcome.kind !== "trait") return fail("invalid_reveal");
        let trait;
        try {
          trait = describeTrait(rules, wheel as TraitWheelId, outcome.optionId);
        } catch {
          return fail("invalid_trait");
        }
        if (trait.tier !== outcome.tier) return fail("invalid_trait");
        reveals.push({ wheel: wheel as TraitWheelId, kind: "trait", ...trait });
      }
      revealed.add(wheel);
    } else if (event.type === "ANTIHERO_PATH_CHOSEN") {
      const parsed = pathOutcome.safeParse(event.outcome);
      if (!parsed.success) return fail("invalid_path");
      if (path) return fail("duplicate_path");
      if (!wheels.every((w) => revealed.has(w))) return fail("path_before_reveals");
      const alignment = reveals.find((r) => r.kind === "alignment");
      if (alignment?.kind !== "alignment" || alignment.alignment !== "antihero")
        return fail("path_without_antihero");
      path = parsed.data.path;
    } else if (event.type === "CHARACTER_REVEALED") {
      const parsed = revealedOutcome.safeParse(event.outcome);
      if (!parsed.success) return fail("invalid_completion");
      final = parsed.data;
    }
  }

  if (!final) return fail("not_completed");
  if (!wheels.every((w) => revealed.has(w))) return fail("missing_reveals");

  const stats = {} as Record<StatId, number>;
  for (const r of reveals) if (r.kind === "stat") stats[r.wheel] = r.value;
  const traits = {} as ReplayedCharacter["traits"];
  for (const r of reveals)
    if (r.kind === "trait")
      traits[r.wheel] = { optionId: r.optionId, label: r.label, tier: r.tier };
  const alignmentReveal = reveals.find((r) => r.kind === "alignment");
  const alignment = alignmentReveal?.kind === "alignment" ? alignmentReveal.alignment : null;
  if (!alignment) return fail("missing_reveals");
  if (alignment === "antihero" && !path) return fail("missing_path");

  const tiers = Object.fromEntries(
    Object.entries(traits).map(([wheel, t]) => [wheel, t.tier])
  ) as Record<TraitWheelId, TierId>;
  const { statTotal, traitBonus, score } = scoreCharacter(rules, stats, tiers);
  const rarity = rarityForScore(rules, score);

  const matches =
    final.name === started.data.name &&
    final.alignment === alignment &&
    final.antiheroPath === path &&
    final.rulesHash === started.data.rulesHash &&
    final.statTotal === statTotal &&
    final.traitBonus === traitBonus &&
    final.score === score &&
    final.rarity === rarity &&
    rules.stats.every((s) => final.stats[s] === stats[s]) &&
    rules.traitWheels.every((w) => final.traits[w.id] === traits[w.id].optionId);
  if (!matches) return fail("completion_mismatch");

  return {
    ok: true,
    character: {
      characterId: first.characterId,
      rulesVersion: rules.version,
      rulesHash: started.data.rulesHash,
      name: started.data.name,
      alignment,
      antiheroPath: path,
      stats,
      traits,
      statTotal,
      traitBonus,
      score,
      rarity,
      reveals,
    },
  };
}

/** True when the replayed facts are exactly the stored character's. */
export function matchesStoredCharacter(replayed: ReplayedCharacter, character: Character) {
  return (
    replayed.characterId === character.id &&
    replayed.rulesVersion === character.rulesVersion &&
    replayed.rulesHash === character.rulesHash &&
    replayed.name === character.name &&
    replayed.alignment === fromDbAlignment(character.alignment) &&
    replayed.antiheroPath === fromDbPath(character.antiheroPath) &&
    replayed.score === character.score &&
    replayed.statTotal === character.statTotal &&
    replayed.traitBonus === character.traitBonus &&
    replayed.rarity === character.rarity.toLowerCase() &&
    Object.entries(replayed.stats).every(([s, v]) => character[s as StatId] === v) &&
    Object.entries(replayed.traits).every(
      ([w, t]) => traitOptionId(character, w as TraitWheelId) === t.optionId
    )
  );
}
