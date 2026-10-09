import { createHash } from "node:crypto";
import { WEIGHT_TOTAL, type GameRules } from "./rules-schema";

/**
 * The parts of the rules that affect outcomes, scores, rarity or ranking.
 * Labels are deliberately excluded: relabelling an option is cosmetic.
 */
export function scoringFingerprint(rules: GameRules) {
  return {
    version: rules.version,
    weightTotal: WEIGHT_TOTAL,
    stats: rules.stats,
    statBands: rules.statBands.map((b) => [b.id, b.min, b.max, b.weight]),
    alignments: rules.alignments.map((a) => [a.id, a.weight]),
    tiers: rules.tiers.map((t) => [t.id, t.bonus]),
    traitWheels: rules.traitWheels.map((w) => [
      w.id,
      w.options.map((o) => [o.id, o.tier, o.weight]),
    ]),
    rarities: rules.rarities.map((r) => [r.id, r.minScore, r.maxScore]),
  };
}

const cache = new WeakMap<GameRules, string>();

/** SHA-256 (hex) of the scoring fingerprint. Stored with every character. */
export function rulesHash(rules: GameRules): string {
  let hash = cache.get(rules);
  if (!hash) {
    hash = createHash("sha256")
      .update(JSON.stringify(scoringFingerprint(rules)))
      .digest("hex");
    cache.set(rules, hash);
  }
  return hash;
}
