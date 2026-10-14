import type { FighterSnapshot, FighterState, Side } from "@/lib/battles/domain";

/** Valid display data and literal stats, independent of generation/scoring code. */
export function fighter(side: Side, overrides: Partial<FighterSnapshot> = {}): FighterSnapshot {
  return {
    side,
    characterId: side === "HERO" ? "000000000001" : "000000000002",
    name: side === "HERO" ? "Captain Ashveil" : "Magister Sorrel",
    playerName: null,
    alignment: side === "HERO" ? "hero" : "villain",
    stats: { strength: 50, speed: 50, intelligence: 50, durability: 50, stamina: 50, luck: 50 },
    traits: {
      power: { optionId: "ember-touch", label: "Ember touch", tier: "common" },
      ability: { optionId: "night-sight", label: "Night sight", tier: "common" },
      weapon: { optionId: "rusty-dagger", label: "Rusty dagger", tier: "common" },
      companion: { optionId: "grumpy-cat", label: "Grumpy cat", tier: "common" },
    },
    generationRulesVersion: 1,
    season: 1,
    score: 300,
    rarity: "common",
    ...overrides,
  };
}

/** State fixtures exercise cap tie-breaks without exposing caller-controlled engine HP. */
export function state(side: Side, overrides: Partial<FighterState> = {}): FighterState {
  return {
    side,
    characterId: side === "HERO" ? "000000000001" : "000000000002",
    stats: fighter(side).stats,
    maxHP: 125,
    hp: 125,
    guardActive: false,
    lastAction: null,
    ...overrides,
  };
}

export function freezeDeep<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freezeDeep);
    Object.freeze(value);
  }
  return value;
}
