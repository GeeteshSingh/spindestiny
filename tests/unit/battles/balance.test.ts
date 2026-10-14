// @vitest-environment node
import { describe, expect, it } from "vitest";
import { simulateBattle } from "@/lib/battles/engine";
import { fighter } from "../../helpers/battle-fixtures";

const values = [1, 20, 50, 80, 100] as const;
const profiles = values.flatMap((strength) =>
  values.flatMap((durability) =>
    values.map((speed) => ({
      strength,
      durability,
      speed,
      intelligence: 50,
      stamina: 50,
      luck: 50,
    }))
  )
);

describe("representative battle-v1 balance (measurements, not approval thresholds)", () => {
  it("terminates safely across 125 profiles and all 15,625 ordered matchups", () => {
    const winners: string[][] = profiles.map(() => []);
    const summary = {
      profiles: profiles.length,
      battles: 0,
      heroWins: 0,
      villainWins: 0,
      ko: 0,
      cap: 0,
      roundsTotal: 0,
      guardActions: 0,
      guardedHits: 0,
      minimumDamageGuardedHits: 0,
      firstMoverWins: 0,
      unequalSpeedBattles: 0,
      unequalSpeedFirstMoverWins: 0,
      mirrorHeroWins: 0,
      sideDependentPairs: 0,
      victoryReasons: {} as Record<string, number>,
      bands: Object.fromEntries(
        ["strength", "durability", "speed"].map((stat) => [
          stat,
          Object.fromEntries(
            values.map((value) => [
              value,
              { heroWins: 0, villainWins: 0, appearancesPerSide: 3125 },
            ])
          ),
        ])
      ) as Record<
        string,
        Record<number, { heroWins: number; villainWins: number; appearancesPerSide: number }>
      >,
      firstRound20KO: null as null | {
        hero: (typeof profiles)[number];
        villain: (typeof profiles)[number];
        winner: string;
      },
    };
    const violations: string[] = [];
    for (let i = 0; i < profiles.length; i++) {
      for (let j = 0; j < profiles.length; j++) {
        const heroStats = profiles[i]!,
          villainStats = profiles[j]!;
        const result = simulateBattle({
          hero: fighter("HERO", { stats: heroStats }),
          villain: fighter("VILLAIN", { stats: villainStats }),
        });
        winners[i]![j] = result.winnerSide;
        summary.battles++;
        summary[result.winnerSide === "HERO" ? "heroWins" : "villainWins"]++;
        summary[result.victoryReason === "KO" ? "ko" : "cap"]++;
        summary.roundsTotal += result.rounds;
        summary.victoryReasons[result.victoryReason] =
          (summary.victoryReasons[result.victoryReason] ?? 0) + 1;
        const first = heroStats.speed >= villainStats.speed ? "HERO" : "VILLAIN";
        if (result.winnerSide === first) summary.firstMoverWins++;
        if (heroStats.speed !== villainStats.speed) {
          summary.unequalSpeedBattles++;
          if (result.winnerSide === first) summary.unequalSpeedFirstMoverWins++;
        }
        if (i === j && result.winnerSide === "HERO") summary.mirrorHeroWins++;
        for (const stat of ["strength", "durability", "speed"] as const) {
          summary.bands[stat]![
            result.winnerSide === "HERO" ? heroStats[stat] : villainStats[stat]
          ]![result.winnerSide === "HERO" ? "heroWins" : "villainWins"]++;
        }
        if (result.rounds < 1 || result.rounds > 20 || result.events.length > 61)
          violations.push(`bounds:${i}/${j}`);
        for (const state of [result.finalStates.hero, result.finalStates.villain]) {
          if (!Number.isInteger(state.hp) || state.hp < 0 || state.hp > state.maxHP)
            violations.push(`health:${i}/${j}`);
        }
        for (const event of result.events) {
          if (event.type === "GUARD_APPLIED") summary.guardActions++;
          if (event.type === "ATTACK_RESOLVED" && event.payload.guardConsumed) {
            summary.guardedHits++;
            if (event.payload.damage === 1) summary.minimumDamageGuardedHits++;
          }
        }
        if (result.rounds === 20 && result.victoryReason === "KO" && !summary.firstRound20KO) {
          summary.firstRound20KO = {
            hero: heroStats,
            villain: villainStats,
            winner: result.winnerSide,
          };
        }
      }
    }
    for (let i = 0; i < profiles.length; i++)
      for (let j = i + 1; j < profiles.length; j++) {
        if (winners[i]![j] === winners[j]![i]) summary.sideDependentPairs++;
      }
    expect(summary.battles).toBe(15625);
    expect(summary.heroWins + summary.villainWins).toBe(15625);
    expect(summary.ko + summary.cap).toBe(15625);
    expect(summary.mirrorHeroWins).toBe(125);
    expect(violations).toEqual([]);
    console.info("BATTLE_V1_BALANCE " + JSON.stringify(summary));
  }, 30_000);
});
