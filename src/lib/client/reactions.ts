import {
  ALIGNMENT_REACTIONS,
  REACTION_BANDS,
  STAT_FALLBACKS,
  STAT_REACTIONS,
  TRAIT_FALLBACKS,
  TRAIT_REACTIONS,
  type StatBandKey,
} from "@/config/reactions";
import type { WheelId, WheelResult } from "./spin-api";

/**
 * Picks a reaction for a revealed result (presentation only; ADR-026). Deterministic:
 * the same result and history always give the same line, so a refresh shows the same
 * reactions. Lines already used in this sequence are skipped while alternatives exist.
 */

export type Reaction = { id: string; text: string };
type Candidate = Reaction;

export function reactionBand(value: number): StatBandKey {
  return (REACTION_BANDS.find((b) => value >= b.min && value <= b.max) ?? REACTION_BANDS[2]!).key;
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const lines = (prefix: string, texts: string[] | undefined, label = ""): Candidate[] =>
  (texts ?? []).map((text, i) => ({ id: `${prefix}:${i}`, text: text.replace("{label}", label) }));

function candidates(result: WheelResult): { specific: Candidate[]; fallback: Candidate[] } {
  if (result.kind === "stat") {
    const band = reactionBand(result.value);
    return {
      specific: lines(`stat:${result.wheel}:${band}`, STAT_REACTIONS[result.wheel]?.[band]),
      fallback: lines(`stat-fallback:${band}`, STAT_FALLBACKS[band]),
    };
  }
  if (result.kind === "trait") {
    return {
      specific: lines(
        `trait:${result.wheel}:${result.tier}`,
        TRAIT_REACTIONS[result.wheel]?.[result.tier],
        result.label
      ),
      fallback: lines(`trait-fallback:${result.tier}`, TRAIT_FALLBACKS[result.tier], result.label),
    };
  }
  return {
    specific: [],
    fallback: lines(`alignment:${result.alignment}`, ALIGNMENT_REACTIONS[result.alignment]),
  };
}

const LAST_RESORT: Reaction = { id: "fallback", text: "The wheel has spoken." };

export function selectReaction(result: WheelResult, used: ReadonlySet<string>): Reaction {
  const { specific, fallback } = candidates(result);
  const key =
    result.kind === "stat"
      ? `${result.wheel}:${result.value}`
      : result.kind === "trait"
        ? `${result.wheel}:${result.optionId}`
        : `alignment:${result.alignment}`;
  const pick = (pool: Candidate[]) => {
    if (pool.length === 0) return null;
    const start = hash(key) % pool.length;
    for (let i = 0; i < pool.length; i++) {
      const candidate = pool[(start + i) % pool.length]!;
      if (!used.has(candidate.id)) return candidate;
    }
    return null;
  };
  return (
    pick(specific) ??
    pick(fallback) ??
    fallback[hash(key) % Math.max(1, fallback.length)] ??
    LAST_RESORT
  );
}

/** Reactions for a sequence of results in reveal order, avoiding repeats. */
export function reactionsFor(results: WheelResult[]): Map<WheelId, Reaction> {
  const used = new Set<string>();
  const map = new Map<WheelId, Reaction>();
  for (const result of results) {
    const reaction = selectReaction(result, used);
    used.add(reaction.id);
    map.set(result.wheel, reaction);
  }
  return map;
}
