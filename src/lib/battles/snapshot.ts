import type { PublicCharacter } from "@/lib/characters/public-view";
import { normalizeSnapshots, type FighterPair, type FighterSnapshot, type Side } from "./domain";

export class FighterEligibilityError extends Error {
  constructor(
    public readonly code: "not_found" | "ineligible_alignment" | "self_battle" | "incomplete",
    message: string
  ) {
    super(message);
    this.name = "FighterEligibilityError";
  }
}

/**
 * Maps a completed, public character to an immutable FighterSnapshot.
 * Validates side, alignment, stats, and trait structures.
 * Antiheroes can enter combat on either side, taking up the mantle of their chosen cause.
 */
export function characterToFighterSnapshot(
  character: PublicCharacter,
  side: Side
): FighterSnapshot {
  if (!character.completedAt) {
    throw new FighterEligibilityError("incomplete", `Character ${character.id} is not completed.`);
  }

  const expectedAlignment = side === "HERO" ? "hero" : "villain";
  const isEligible =
    character.alignment === expectedAlignment ||
    character.alignment === "antihero";

  if (!isEligible) {
    throw new FighterEligibilityError(
      "ineligible_alignment",
      `Character ${character.id} has alignment "${character.alignment}", expected "${expectedAlignment}" for ${side}.`
    );
  }

  return {
    side,
    characterId: character.id,
    name: character.name,
    playerName: character.playerName,
    alignment: expectedAlignment,
    originalAlignment: character.alignment,
    antiheroPath: character.antiheroPath ?? null,
    stats: {
      strength: character.stats.strength,
      speed: character.stats.speed,
      intelligence: character.stats.intelligence,
      durability: character.stats.durability,
      stamina: character.stats.stamina,
      luck: character.stats.luck,
    },
    traits: {
      power: character.traits.power,
      ability: character.traits.ability,
      weapon: character.traits.weapon,
      companion: character.traits.companion,
    },
    generationRulesVersion: character.rulesVersion,
    season: character.season,
    score: character.score,
    rarity: character.rarity,
  };
}

/**
 * Validates eligibility of both fighters and packages them into a verified FighterPair.
 * Rejects self-battles and alignment mismatches.
 */
export function buildFighterPair(
  heroCharacter: PublicCharacter | null,
  villainCharacter: PublicCharacter | null
): FighterPair<FighterSnapshot> {
  if (!heroCharacter) {
    throw new FighterEligibilityError("not_found", "Hero fighter not found or not public.");
  }
  if (!villainCharacter) {
    throw new FighterEligibilityError("not_found", "Villain fighter not found or not public.");
  }
  if (heroCharacter.id === villainCharacter.id) {
    throw new FighterEligibilityError("self_battle", "A character cannot battle itself.");
  }

  const hero = characterToFighterSnapshot(heroCharacter, "HERO");
  const villain = characterToFighterSnapshot(villainCharacter, "VILLAIN");

  return normalizeSnapshots({ hero, villain });
}
