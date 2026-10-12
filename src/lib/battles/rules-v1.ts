import type { FighterState, Side, Victory, VictoryReason } from "./domain";

/** Combat versioning is independent of character generation rules. */
export const BATTLE_V1 = Object.freeze({
  rulesVersion: "battle-v1",
  maxRounds: 20,
  guardThresholdPercent: 35,
} as const);

export function maxHealth(durability: number): number {
  return 100 + Math.round(durability / 2);
}

export function attackDamage(strength: number, durability: number, guarded: boolean): number {
  const raw = Math.max(1, 6 + Math.floor(strength / 5) - Math.floor(durability / 12));
  return guarded ? Math.max(1, Math.ceil(raw / 2)) : raw;
}

export function initiative(hero: FighterState, villain: FighterState): readonly [Side, Side] {
  return hero.stats.speed >= villain.stats.speed ? ["HERO", "VILLAIN"] : ["VILLAIN", "HERO"];
}

/** Called on KO or at the round cap, never as an early termination policy. */
export function resolveVictory(hero: FighterState, villain: FighterState): Victory {
  if (hero.hp <= 0 && villain.hp <= 0) throw new RangeError("Both fighters cannot be knocked out");
  if (hero.hp <= 0) return { winnerSide: "VILLAIN", victoryReason: "KO" };
  if (villain.hp <= 0) return { winnerSide: "HERO", victoryReason: "KO" };
  const ratio = hero.hp * villain.maxHP - villain.hp * hero.maxHP;
  if (ratio !== 0) return { winnerSide: ratio > 0 ? "HERO" : "VILLAIN", victoryReason: "HP_RATIO" };
  const ties: readonly ["durability" | "strength" | "speed", VictoryReason][] = [
    ["durability", "DURABILITY_TIE"],
    ["strength", "STRENGTH_TIE"],
    ["speed", "SPEED_TIE"],
  ];
  for (const [stat, victoryReason] of ties) {
    const difference = hero.stats[stat] - villain.stats[stat];
    if (difference !== 0) return { winnerSide: difference > 0 ? "HERO" : "VILLAIN", victoryReason };
  }
  return { winnerSide: "HERO", victoryReason: "SIDE_TIE" };
}
