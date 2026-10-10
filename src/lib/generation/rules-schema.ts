import { z } from "zod";

/** Every weight table sums to this, so a draw is an integer in [0, WEIGHT_TOTAL). */
export const WEIGHT_TOTAL = 10_000;

export const STAT_IDS = [
  "strength",
  "speed",
  "intelligence",
  "durability",
  "stamina",
  "luck",
] as const;
export const TRAIT_WHEEL_IDS = ["power", "ability", "weapon", "companion"] as const;
/** Every alignment any rules version may declare. v1: hero, villain. v2 adds antihero. */
export const ALIGNMENT_IDS = ["hero", "villain", "antihero"] as const;
export const TIER_IDS = ["common", "uncommon", "rare", "legendary"] as const;
export const RARITY_IDS = ["common", "uncommon", "rare", "epic", "legendary"] as const;

export const OPTIONS_PER_TRAIT_WHEEL = 12;

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "must be a lowercase slug");
const label = z.string().trim().min(1);
const weight = z.number().int().positive();
const integer = z.number().int();

const statBandSchema = z.strictObject({ id: slug, label, min: integer, max: integer, weight });
const alignmentSchema = z.strictObject({ id: z.enum(ALIGNMENT_IDS), label, weight });
const tierSchema = z.strictObject({
  id: z.enum(TIER_IDS),
  label,
  bonus: z.number().int().nonnegative(),
});
const traitOptionSchema = z.strictObject({ id: slug, label, tier: z.enum(TIER_IDS), weight });
const traitWheelSchema = z.strictObject({
  id: z.enum(TRAIT_WHEEL_IDS),
  label,
  options: z.array(traitOptionSchema).length(OPTIONS_PER_TRAIT_WHEEL),
});
const raritySchema = z.strictObject({
  id: z.enum(RARITY_IDS),
  label,
  minScore: integer,
  maxScore: integer,
});

const baseRulesSchema = z.strictObject({
  version: z.number().int().positive(),
  stats: z.array(z.enum(STAT_IDS)).length(STAT_IDS.length),
  statBands: z.array(statBandSchema).min(1),
  alignments: z.array(alignmentSchema).min(2).max(ALIGNMENT_IDS.length),
  tiers: z.array(tierSchema).length(TIER_IDS.length),
  traitWheels: z.array(traitWheelSchema).length(TRAIT_WHEEL_IDS.length),
  rarities: z.array(raritySchema).length(RARITY_IDS.length),
});

type BaseRules = z.infer<typeof baseRulesSchema>;

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function duplicates(values: string[]): string[] {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) dupes.add(value);
    seen.add(value);
  }
  return [...dupes];
}

/** Lowest and highest score the rules can produce. */
export function scoreBounds(rules: BaseRules): { min: number; max: number } {
  const bonusFor = new Map(rules.tiers.map((t) => [t.id, t.bonus]));
  const statMin = rules.statBands[0]?.min ?? 0;
  const statMax = rules.statBands.at(-1)?.max ?? 0;
  let traitMin = 0;
  let traitMax = 0;
  for (const wheel of rules.traitWheels) {
    const bonuses = wheel.options.map((o) => bonusFor.get(o.tier) ?? 0);
    traitMin += Math.min(...bonuses);
    traitMax += Math.max(...bonuses);
  }
  return {
    min: rules.stats.length * statMin + traitMin,
    max: rules.stats.length * statMax + traitMax,
  };
}

export const gameRulesSchema = baseRulesSchema.superRefine((rules, ctx) => {
  const issue = (message: string, path: (string | number)[] = []) =>
    ctx.addIssue({ code: "custom", message, path });

  for (const dupe of duplicates(rules.stats)) issue(`duplicate stat "${dupe}"`, ["stats"]);

  // Stat bands: contiguous, ordered, covering exactly 1–100, weights summing to the total.
  const bands = rules.statBands;
  for (const dupe of duplicates(bands.map((b) => b.id)))
    issue(`duplicate band "${dupe}"`, ["statBands"]);
  bands.forEach((band, i) => {
    if (band.min > band.max) issue(`band "${band.id}" has min > max`, ["statBands", i]);
    if (i > 0 && band.min !== bands[i - 1]!.max + 1)
      issue(`band "${band.id}" must start right after the previous band`, ["statBands", i]);
  });
  if (bands[0]?.min !== 1) issue("stat bands must start at 1", ["statBands"]);
  if (bands.at(-1)?.max !== 100) issue("stat bands must end at 100", ["statBands"]);
  if (sum(bands.map((b) => b.weight)) !== WEIGHT_TOTAL)
    issue(`stat band weights must sum to ${WEIGHT_TOTAL}`, ["statBands"]);

  for (const dupe of duplicates(rules.alignments.map((a) => a.id)))
    issue(`duplicate alignment "${dupe}"`, ["alignments"]);
  const alignmentIds = rules.alignments.map((a) => a.id);
  if (!alignmentIds.includes("hero") || !alignmentIds.includes("villain"))
    issue("alignments must include hero and villain", ["alignments"]);
  if (sum(rules.alignments.map((a) => a.weight)) !== WEIGHT_TOTAL)
    issue(`alignment weights must sum to ${WEIGHT_TOTAL}`, ["alignments"]);

  for (const dupe of duplicates(rules.tiers.map((t) => t.id)))
    issue(`duplicate tier "${dupe}"`, ["tiers"]);

  for (const dupe of duplicates(rules.traitWheels.map((w) => w.id)))
    issue(`duplicate trait wheel "${dupe}"`, ["traitWheels"]);
  rules.traitWheels.forEach((wheel, i) => {
    if (sum(wheel.options.map((o) => o.weight)) !== WEIGHT_TOTAL)
      issue(`option weights on "${wheel.id}" must sum to ${WEIGHT_TOTAL}`, ["traitWheels", i]);
  });
  const optionIds = rules.traitWheels.flatMap((w) => w.options.map((o) => o.id));
  for (const dupe of duplicates(optionIds))
    issue(`duplicate trait option id "${dupe}"`, ["traitWheels"]);

  // Rarities: contiguous, ordered, covering every possible score.
  const rarities = rules.rarities;
  for (const dupe of duplicates(rarities.map((r) => r.id)))
    issue(`duplicate rarity "${dupe}"`, ["rarities"]);
  rarities.forEach((rarity, i) => {
    if (rarity.minScore > rarity.maxScore)
      issue(`rarity "${rarity.id}" has minScore > maxScore`, ["rarities", i]);
    if (i > 0 && rarity.minScore !== rarities[i - 1]!.maxScore + 1)
      issue(`rarity "${rarity.id}" must start right after the previous tier`, ["rarities", i]);
  });
  const bounds = scoreBounds(rules);
  if (rarities[0]?.minScore !== bounds.min)
    issue(`rarities must start at the minimum possible score ${bounds.min}`, ["rarities"]);
  if (rarities.at(-1)?.maxScore !== bounds.max)
    issue(`rarities must end at the maximum possible score ${bounds.max}`, ["rarities"]);
});

export type GameRules = z.infer<typeof gameRulesSchema>;
export type StatId = (typeof STAT_IDS)[number];
export type TraitWheelId = (typeof TRAIT_WHEEL_IDS)[number];
export type AlignmentId = (typeof ALIGNMENT_IDS)[number];
export type TierId = (typeof TIER_IDS)[number];
export type RarityId = (typeof RARITY_IDS)[number];

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

/** Validates a rules config and returns a frozen copy. Throws on any violation. */
export function parseGameRules(input: unknown): GameRules {
  return deepFreeze(gameRulesSchema.parse(input));
}
