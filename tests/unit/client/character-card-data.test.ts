// @vitest-environment node
import { describe, expect, it } from "vitest";
import { toCharacterCardData } from "@/lib/client/character-card-data";
import type { PublicCharacter } from "@/lib/client/spin-api";

const character: PublicCharacter = {
  id: "0a1b2c3d4e5f",
  name: "Captain Ashveil the Unbending",
  playerName: null,
  alignment: "hero",
  antiheroPath: null,
  rarity: "uncommon",
  score: 338,
  statTotal: 324,
  traitBonus: 14,
  stats: { strength: 72, speed: 58, intelligence: 34, durability: 88, stamina: 63, luck: 9 },
  traits: {
    power: { optionId: "stormcall", label: "Stormcall", tier: "rare" },
    ability: { optionId: "night-sight", label: "Night sight", tier: "common" },
    weapon: { optionId: "tide-iron-glaive", label: "Tide-iron glaive", tier: "uncommon" },
    companion: { optionId: "lantern-owl", label: "Lantern owl", tier: "common" },
  },
  rulesVersion: 1,
  season: 1,
  createdAt: "2026-10-11T06:00:00.000Z",
  completedAt: "2026-10-11T06:05:00.000Z",
};

describe("toCharacterCardData", () => {
  it("copies the server's score and rarity without recalculating", () => {
    const tampered = { ...character, score: 999, rarity: "legendary" as const };
    const card = toCharacterCardData(tampered);
    expect(card.score).toBe(999);
    expect(card.rarity).toBe("Legendary");
    expect(card.rarityTier).toBe("legendary");
  });

  it("lists all six stats and four traits with their labels, in wheel order", () => {
    const card = toCharacterCardData(character);
    expect(card.name).toBe(character.name);
    expect(card.alignment).toBe("hero");
    expect(card.stats).toEqual([
      { label: "Strength", value: 72 },
      { label: "Speed", value: 58 },
      { label: "Intelligence", value: 34 },
      { label: "Durability", value: 88 },
      { label: "Stamina", value: 63 },
      { label: "Luck", value: 9 },
    ]);
    expect(card.traits).toEqual([
      { label: "Primary power", value: "Stormcall" },
      { label: "Secondary ability", value: "Night sight" },
      { label: "Weapon", value: "Tide-iron glaive" },
      { label: "Companion", value: "Lantern owl" },
    ]);
  });
});
