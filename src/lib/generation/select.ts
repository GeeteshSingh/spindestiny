import { drawInt, type RandomSource } from "./random";
import type { GameRules, TraitWheelId } from "./rules-schema";

type Weighted = { readonly weight: number };

/**
 * Picks one item with probability weight / total. Draws one integer r in
 * [0, total) and returns the first item whose cumulative weight exceeds r.
 */
export function pickWeighted<T extends Weighted>(items: readonly T[], rng: RandomSource): T {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  if (items.length === 0 || total <= 0) throw new RangeError("Nothing to pick from");
  const r = drawInt(rng, 0, total);
  let cumulative = 0;
  for (const item of items) {
    cumulative += item.weight;
    if (r < cumulative) return item;
  }
  throw new Error("unreachable: draw exceeded total weight");
}

export type StatRoll = { value: number; bandId: string };

/** Two-stage stat roll: pick a band by weight, then a value uniformly inside it. */
export function rollStat(rules: GameRules, rng: RandomSource): StatRoll {
  const band = pickWeighted(rules.statBands, rng);
  return { value: drawInt(rng, band.min, band.max + 1), bandId: band.id };
}

export function pickTraitOption(rules: GameRules, wheelId: TraitWheelId, rng: RandomSource) {
  const wheel = rules.traitWheels.find((w) => w.id === wheelId);
  if (!wheel) throw new RangeError(`Unknown trait wheel "${wheelId}"`);
  return pickWeighted(wheel.options, rng);
}
