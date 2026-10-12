import type { CharacterCardData } from "@/components/character/character-card";
import { wheels } from "@/config/wheels";
import type { PublicCharacter } from "./spin-api";

const label = new Map(wheels.map((w) => [w.id, w.label]));
const STATS = ["strength", "speed", "intelligence", "durability", "stamina", "luck"] as const;
const TRAITS = ["power", "ability", "weapon", "companion"] as const;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Chose to save mankind" / "Chose to destroy mankind". */
export function pathLabel(path: "save" | "destroy"): string {
  return path === "save" ? "Chose to save mankind" : "Chose to destroy mankind";
}

/** Presents a server character. Score and rarity are copied, never recalculated. */
export function toCharacterCardData(character: PublicCharacter): CharacterCardData {
  return {
    name: character.name,
    playerName: character.playerName,
    alignment: character.alignment,
    rarity: capitalize(character.rarity),
    rarityTier: character.rarity,
    ...(character.antiheroPath ? { path: pathLabel(character.antiheroPath) } : {}),
    score: character.score,
    stats: STATS.map((id) => ({ label: label.get(id) ?? id, value: character.stats[id] })),
    traits: TRAITS.map((id) => ({ label: label.get(id) ?? id, value: character.traits[id].label })),
  };
}
