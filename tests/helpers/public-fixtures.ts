import type { PublicCharacter } from "@/lib/characters/public-view";
import type { LeaderboardEntry } from "@/lib/leaderboard/query";

export function entry(rank: number, overrides: Partial<LeaderboardEntry> = {}): LeaderboardEntry {
  return {
    rank,
    id: rank.toString(36).padStart(12, "0"),
    name: `Character Number ${rank}`,
    playerName: null,
    alignment: rank % 2 ? "hero" : "villain",
    rarity: "uncommon",
    score: 500 - rank,
    createdAt: "2026-10-10T23:30:00.000Z",
    ...overrides,
  };
}

export const publicCharacter: PublicCharacter = {
  id: "0a1b2c3d4e5f",
  name: "Magister Sorrel the Riddle-Keeper",
  playerName: "Night Owl",
  alignment: "villain",
  antiheroPath: null,
  rarity: "uncommon",
  score: 349,
  statTotal: 339,
  traitBonus: 10,
  stats: { strength: 61, speed: 40, intelligence: 88, durability: 52, stamina: 47, luck: 51 },
  traits: {
    power: { optionId: "ember-touch", label: "Ember touch", tier: "common" },
    ability: { optionId: "night-sight", label: "Night sight", tier: "common" },
    weapon: { optionId: "rusty-dagger", label: "Rusty dagger", tier: "common" },
    companion: { optionId: "grumpy-cat", label: "Grumpy cat", tier: "uncommon" },
  },
  rulesVersion: 1,
  season: 1,
  createdAt: "2026-10-10T23:30:00.000Z",
  completedAt: "2026-10-10T23:35:00.000Z",
};
