import { generateName, nameListsV1, type NameLists } from "./names";
import type { RandomSource } from "./random";
import type {
  AlignmentId,
  GameRules,
  RarityId,
  StatId,
  TierId,
  TraitWheelId,
} from "./rules-schema";
import { rulesHash } from "./rules-hash";
import { rarityForScore, scoreCharacter } from "./scoring";
import { pickTraitOption, pickWeighted, rollStat } from "./select";

export type GeneratedTrait = { optionId: string; tier: TierId };

export type GeneratedCharacter = {
  rulesVersion: number;
  rulesHash: string;
  name: string;
  alignment: AlignmentId;
  stats: Record<StatId, number>;
  /** Band each stat landed in, so the wheel animation can show the real segment. */
  statBands: Record<StatId, string>;
  traits: Record<TraitWheelId, GeneratedTrait>;
  statTotal: number;
  traitBonus: number;
  score: number;
  rarity: RarityId;
};

/**
 * Generates a complete character. Pure: no I/O and no hidden state; all
 * randomness comes from `rng`, so a deterministic source gives identical output.
 * Production callers pass `cryptoRandom`.
 *
 * Draw order: alignment; each stat in `rules.stats` order (band, then value);
 * each trait wheel in `rules.traitWheels` order; then title, given name, epithet.
 */
export function generateCharacter(
  rules: GameRules,
  rng: RandomSource,
  names: NameLists = nameListsV1
): GeneratedCharacter {
  const alignment = pickWeighted(rules.alignments, rng).id;

  const stats = {} as Record<StatId, number>;
  const statBands = {} as Record<StatId, string>;
  for (const stat of rules.stats) {
    const roll = rollStat(rules, rng);
    stats[stat] = roll.value;
    statBands[stat] = roll.bandId;
  }

  const traits = {} as Record<TraitWheelId, GeneratedTrait>;
  for (const wheel of rules.traitWheels) {
    const option = pickTraitOption(rules, wheel.id, rng);
    traits[wheel.id] = { optionId: option.id, tier: option.tier };
  }

  const name = generateName(rng, names);

  const tiers = Object.fromEntries(
    Object.entries(traits).map(([wheel, trait]) => [wheel, trait.tier])
  ) as Record<TraitWheelId, TierId>;
  const { statTotal, traitBonus, score } = scoreCharacter(rules, stats, tiers);

  return {
    rulesVersion: rules.version,
    rulesHash: rulesHash(rules),
    name,
    alignment,
    stats,
    statBands,
    traits,
    statTotal,
    traitBonus,
    score,
    rarity: rarityForScore(rules, score),
  };
}
