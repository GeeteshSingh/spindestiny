import { WEIGHT_TOTAL, type GameRules } from "./rules-schema";

/**
 * Human-readable odds computed from the versioned rules the server draws from, shared by
 * every page or image that publishes them, so published numbers can't drift.
 */

export function percent(weight: number): string {
  const p = (weight / WEIGHT_TOTAL) * 100;
  return `${Number.isInteger(p) ? p : p.toFixed(1)}%`;
}

export function alignmentOdds(rules: GameRules) {
  return rules.alignments.map((a) => ({ id: a.id, label: a.label, percent: percent(a.weight) }));
}

export function tierOdds(rules: GameRules) {
  return rules.traitWheels.map((wheel) => ({
    id: wheel.id,
    label: wheel.label,
    tiers: rules.tiers.map((tier) => {
      const options = wheel.options.filter((o) => o.tier === tier.id);
      return {
        id: tier.id,
        label: tier.label,
        percent: percent(options.reduce((n, o) => n + o.weight, 0)),
        count: options.length,
      };
    }),
  }));
}

export function scoreRange(rules: GameRules) {
  const statMin = rules.statBands[0]!.min;
  const statMax = rules.statBands.at(-1)!.max;
  const bonuses = rules.tiers.map((t) => t.bonus);
  return {
    min: rules.stats.length * statMin + rules.traitWheels.length * Math.min(...bonuses),
    max: rules.stats.length * statMax + rules.traitWheels.length * Math.max(...bonuses),
  };
}
