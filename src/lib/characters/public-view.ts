import type { Character } from "@prisma/client";
import { fromDbAlignment, fromDbPath, type AntiheroPathId } from "./alignment";
import type {
  AlignmentId,
  GameRules,
  RarityId,
  StatId,
  TierId,
  TraitWheelId,
} from "@/lib/generation/rules-schema";

export type PublicTrait = { optionId: string; label: string; tier: TierId };

/** Everything about a completed character that may be shown publicly. No session data. */
export type PublicCharacter = {
  id: string;
  name: string;
  /** The display name the player chose (ADR-036); null for characters made before names. */
  playerName: string | null;
  alignment: AlignmentId;
  /** The player's choice, for Antiheroes only (ADR-026); null otherwise. */
  antiheroPath: AntiheroPathId | null;
  rarity: RarityId;
  score: number;
  statTotal: number;
  traitBonus: number;
  stats: Record<StatId, number>;
  traits: Record<TraitWheelId, PublicTrait>;
  rulesVersion: number;
  season: number;
  createdAt: string;
  completedAt: string;
};

const TRAIT_COLUMNS: Record<TraitWheelId, "powerId" | "abilityId" | "weaponId" | "companionId"> = {
  power: "powerId",
  ability: "abilityId",
  weapon: "weaponId",
  companion: "companionId",
};

export function traitOptionId(character: Character, wheel: TraitWheelId): string {
  return character[TRAIT_COLUMNS[wheel]];
}

export function describeTrait(
  rules: GameRules,
  wheel: TraitWheelId,
  optionId: string
): PublicTrait {
  const option = rules.traitWheels
    .find((w) => w.id === wheel)
    ?.options.find((o) => o.id === optionId);
  if (!option) throw new Error(`Unknown option "${optionId}" on wheel "${wheel}"`);
  return { optionId: option.id, label: option.label, tier: option.tier };
}

export function toPublicCharacter(rules: GameRules, character: Character): PublicCharacter {
  if (!character.completedAt) throw new Error("Only completed characters are public");
  const stats = Object.fromEntries(rules.stats.map((s) => [s, character[s]])) as Record<
    StatId,
    number
  >;
  const traits = Object.fromEntries(
    rules.traitWheels.map((w) => [w.id, describeTrait(rules, w.id, traitOptionId(character, w.id))])
  ) as Record<TraitWheelId, PublicTrait>;
  return {
    id: character.id,
    name: character.name,
    playerName: character.playerName,
    alignment: fromDbAlignment(character.alignment),
    antiheroPath: fromDbPath(character.antiheroPath),
    rarity: character.rarity.toLowerCase() as RarityId,
    score: character.score,
    statTotal: character.statTotal,
    traitBonus: character.traitBonus,
    stats,
    traits,
    rulesVersion: character.rulesVersion,
    season: character.season,
    createdAt: character.createdAt.toISOString(),
    completedAt: character.completedAt.toISOString(),
  };
}
