// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { StatId, TierId, TraitWheelId } from "@/lib/generation/rules-schema";
import { rulesV1 } from "@/lib/generation/rules-v1";
import { rarityForScore, scoreCharacter } from "@/lib/generation/scoring";
import { spread } from "../../helpers/random";

// Expected values are written out from docs/GAME_RULES.md, independent of the config.
const BONUS: Record<TierId, number> = { common: 0, uncommon: 4, rare: 10, legendary: 20 };
const STATS: StatId[] = ["strength", "speed", "intelligence", "durability", "stamina", "luck"];
const WHEELS: TraitWheelId[] = ["power", "ability", "weapon", "companion"];

function expectedRarity(score: number) {
  if (score >= 440) return "legendary";
  if (score >= 400) return "epic";
  if (score >= 350) return "rare";
  if (score >= 310) return "uncommon";
  return "common";
}

function statsSumming(total: number): Record<StatId, number> {
  const values = spread(total, 6);
  return Object.fromEntries(STATS.map((s, i) => [s, values[i]!])) as Record<StatId, number>;
}

function tiers(...list: TierId[]): Record<TraitWheelId, TierId> {
  return Object.fromEntries(WHEELS.map((w, i) => [w, list[i] ?? "common"])) as Record<
    TraitWheelId,
    TierId
  >;
}

describe("score and rarity boundaries (docs/TEST_STRATEGY.md)", () => {
  it.each<[string, number, TierId[], number, number, string]>([
    ["minimum: all stats 1, all Common", 6, [], 0, 6, "common"],
    [
      "maximum: all stats 100, all Legendary",
      600,
      ["legendary", "legendary", "legendary", "legendary"],
      80,
      680,
      "legendary",
    ],
    ["upper Common", 309, [], 0, 309, "common"],
    ["lower Uncommon", 306, ["uncommon"], 4, 310, "uncommon"],
    ["upper Uncommon", 349, [], 0, 349, "uncommon"],
    ["lower Rare", 340, ["rare"], 10, 350, "rare"],
    ["upper Rare", 399, [], 0, 399, "rare"],
    ["lower Epic", 380, ["legendary"], 20, 400, "epic"],
    ["upper Epic", 439, [], 0, 439, "epic"],
    ["lower Legendary from stats alone", 440, [], 0, 440, "legendary"],
    ["lower Legendary with trait bonus", 400, ["legendary", "legendary"], 40, 440, "legendary"],
  ])("%s", (_name, statTotal, tierList, traitBonus, score, rarity) => {
    const result = scoreCharacter(rulesV1, statsSumming(statTotal), tiers(...tierList));
    expect(result).toEqual({ statTotal, traitBonus, score });
    expect(rarityForScore(rulesV1, score)).toBe(rarity);
  });

  it("worked example: Captain Ashveil the Unbending scores 338, Uncommon", () => {
    const stats = {
      strength: 72,
      speed: 58,
      intelligence: 34,
      durability: 88,
      stamina: 63,
      luck: 9,
    };
    const result = scoreCharacter(rulesV1, stats, {
      power: "rare",
      ability: "common",
      weapon: "uncommon",
      companion: "common",
    });
    expect(result).toEqual({ statTotal: 324, traitBonus: 14, score: 338 });
    expect(rarityForScore(rulesV1, 338)).toBe("uncommon");
  });
});

describe("rarityForScore", () => {
  it("matches the published thresholds for every possible score", () => {
    for (let score = 6; score <= 680; score++) {
      expect(rarityForScore(rulesV1, score)).toBe(expectedRarity(score));
    }
  });

  it.each([5, 681, 309.5, Number.NaN, Number.POSITIVE_INFINITY, -1])("throws for %s", (bad) => {
    expect(() => rarityForScore(rulesV1, bad)).toThrow(RangeError);
  });
});

describe("trait bonus", () => {
  const tierIds: TierId[] = ["common", "uncommon", "rare", "legendary"];
  it("is the sum of the four tier bonuses for all 256 combinations", () => {
    let checked = 0;
    for (const a of tierIds)
      for (const b of tierIds)
        for (const c of tierIds)
          for (const d of tierIds) {
            const { traitBonus } = scoreCharacter(rulesV1, statsSumming(6), tiers(a, b, c, d));
            expect(traitBonus).toBe(BONUS[a] + BONUS[b] + BONUS[c] + BONUS[d]);
            checked++;
          }
    expect(checked).toBe(256);
  });
});

describe("scoreCharacter input validation", () => {
  it.each([0, 101, 50.5, Number.NaN])("rejects a stat of %s", (bad) => {
    expect(() => scoreCharacter(rulesV1, { ...statsSumming(300), luck: bad }, tiers())).toThrow(
      RangeError
    );
  });
});
