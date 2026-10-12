import type { Character, SpinEvent } from "@prisma/client";
import { toDbAlignment } from "@/lib/characters/alignment";
import { generateCharacter } from "@/lib/generation/generate";
import { rulesForVersion } from "@/lib/generation/rules";
import type { GameRules } from "@/lib/generation/rules-schema";
import {
  characterRevealedEvent,
  EVENT_VERSION,
  pathEvent,
  revealEvent,
  startedEvent,
  type EventDraft,
} from "@/lib/reels/events";
import { revealOrder, type WheelId } from "@/lib/sessions/view";
import { seededRandom } from "./random";

/**
 * Synthetic characters and their event logs, built with the real generator and the same
 * event drafts the session service records (no database). Test data only.
 */

export function characterRow(
  rules: GameRules,
  seed: number,
  overrides: Partial<Character> = {}
): Character {
  const g = generateCharacter(rules, seededRandom(seed));
  const at = new Date("2026-10-15T10:00:00.000Z");
  return {
    id: `c${String(seed).padStart(11, "0")}`.slice(0, 12),
    sessionId: "00000000-0000-4000-8000-000000000001",
    name: g.name,
    playerName: null,
    alignment: toDbAlignment(g.alignment),
    ...g.stats,
    powerId: g.traits.power.optionId,
    abilityId: g.traits.ability.optionId,
    weaponId: g.traits.weapon.optionId,
    companionId: g.traits.companion.optionId,
    statTotal: g.statTotal,
    traitBonus: g.traitBonus,
    score: g.score,
    rarity: g.rarity.toUpperCase() as Character["rarity"],
    rulesVersion: g.rulesVersion,
    rulesHash: g.rulesHash,
    season: 1,
    createdAt: at,
    completedAt: at,
    hiddenAt: null,
    antiheroPath: g.alignment === "antihero" ? "SAVE" : null,
    ...overrides,
  };
}

/** Finds a seed whose character matches `predicate` (deterministic search). */
export function findCharacter(
  rules: GameRules,
  predicate: (c: Character) => boolean,
  overrides: Partial<Character> = {}
): Character {
  for (let seed = 1; seed < 50_000; seed++) {
    const c = characterRow(rules, seed, overrides);
    if (predicate(c)) return c;
  }
  throw new Error("No matching seed");
}

export function eventRows(
  character: Character,
  order: WheelId[] = revealOrder(rulesForVersion(character.rulesVersion))
): SpinEvent[] {
  const rules = rulesForVersion(character.rulesVersion);
  const drafts: EventDraft[] = [
    startedEvent(character.name, character.rulesHash),
    ...order.map((w) => revealEvent(rules, character, w)),
    ...(character.antiheroPath
      ? [pathEvent(character.antiheroPath === "SAVE" ? "save" : "destroy")]
      : []),
    characterRevealedEvent(rules, character),
  ];
  return drafts.map((d, i) => ({
    id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    sessionId: character.sessionId,
    seq: i + 1,
    type: d.type,
    version: EVENT_VERSION,
    offsetMs: BigInt(i * 1000),
    wheel: d.wheel ?? null,
    outcome: d.outcome as SpinEvent["outcome"],
    characterId: character.id,
    rulesVersion: character.rulesVersion,
    dedupeKey: d.dedupeKey,
    createdAt: character.createdAt,
  }));
}
