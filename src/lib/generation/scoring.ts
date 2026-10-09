import type { GameRules, RarityId, StatId, TierId, TraitWheelId } from "./rules-schema";

export type ScoreBreakdown = { statTotal: number; traitBonus: number; score: number };

export function tierBonus(rules: GameRules, tier: TierId): number {
  const found = rules.tiers.find((t) => t.id === tier);
  if (!found) throw new RangeError(`Unknown tier "${tier}"`);
  return found.bonus;
}

/**
 * score = sum of the stats + the tier bonus of each trait wheel.
 * Inputs are validated so a bad caller can never produce an out-of-range score.
 */
export function scoreCharacter(
  rules: GameRules,
  stats: Readonly<Record<StatId, number>>,
  traitTiers: Readonly<Record<TraitWheelId, TierId>>
): ScoreBreakdown {
  const statMin = rules.statBands[0]!.min;
  const statMax = rules.statBands.at(-1)!.max;
  let statTotal = 0;
  for (const stat of rules.stats) {
    const value = stats[stat];
    if (!Number.isInteger(value) || value < statMin || value > statMax) {
      throw new RangeError(`${stat} must be an integer from ${statMin} to ${statMax}`);
    }
    statTotal += value;
  }
  let traitBonus = 0;
  for (const wheel of rules.traitWheels) traitBonus += tierBonus(rules, traitTiers[wheel.id]);
  return { statTotal, traitBonus, score: statTotal + traitBonus };
}

/** Rarity is derived from the score, never rolled. Throws for impossible scores. */
export function rarityForScore(rules: GameRules, score: number): RarityId {
  if (!Number.isInteger(score)) throw new RangeError(`Score must be an integer, got ${score}`);
  const tier = rules.rarities.find((r) => score >= r.minScore && score <= r.maxScore);
  if (!tier) throw new RangeError(`Score ${score} is outside the possible range`);
  return tier.id;
}
