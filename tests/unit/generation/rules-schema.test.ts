// @vitest-environment node
import { describe, expect, it } from "vitest";
import { gameRulesSchema, parseGameRules, scoreBounds } from "@/lib/generation/rules-schema";
import { rulesV1 } from "@/lib/generation/rules-v1";

/** A mutable deep copy of the approved v1 rules. */
function copy() {
  return structuredClone(rulesV1) as unknown as {
    [key: string]: unknown;
    statBands: { id: string; min: number; max: number; weight: number }[];
    alignments: { id: string; weight: number }[];
    tiers: { id: string; bonus: number }[];
    traitWheels: { id: string; options: { id: string; tier: string; weight: number }[] }[];
    rarities: { id: string; minScore: number; maxScore: number }[];
    stats: string[];
  };
}

function rejects(mutate: (rules: ReturnType<typeof copy>) => void) {
  const rules = copy();
  mutate(rules);
  return !gameRulesSchema.safeParse(rules).success;
}

describe("rules v1 config", () => {
  it("passes validation", () => {
    expect(gameRulesSchema.safeParse(structuredClone(rulesV1)).success).toBe(true);
  });

  it("can score from 6 to 680", () => {
    expect(scoreBounds(rulesV1)).toEqual({ min: 6, max: 680 });
  });

  it("is frozen so nothing can change it at runtime", () => {
    expect(Object.isFrozen(rulesV1)).toBe(true);
    expect(Object.isFrozen(rulesV1.statBands[0])).toBe(true);
    expect(Object.isFrozen(rulesV1.traitWheels[0]!.options)).toBe(true);
  });

  it("parseGameRules throws on invalid input", () => {
    expect(() => parseGameRules({ version: 1 })).toThrow();
  });
});

describe("rejects invalid configs", () => {
  it.each<[string, (r: ReturnType<typeof copy>) => void]>([
    ["stat band weights not summing to 10,000", (r) => (r.statBands[0]!.weight += 1)],
    [
      "a zero band weight",
      (r) => {
        r.statBands[1]!.weight += r.statBands[0]!.weight;
        r.statBands[0]!.weight = 0;
      },
    ],
    [
      "a negative band weight",
      (r) => {
        r.statBands[1]!.weight += 1600;
        r.statBands[0]!.weight = -100;
      },
    ],
    [
      "a non-integer band weight",
      (r) => {
        r.statBands[0]!.weight = 1499.5;
        r.statBands[1]!.weight = 2500.5;
      },
    ],
    ["a gap between bands", (r) => (r.statBands[1]!.min = 22)],
    ["overlapping bands", (r) => (r.statBands[1]!.min = 20)],
    ["bands out of order", (r) => r.statBands.reverse()],
    ["bands not starting at 1", (r) => (r.statBands[0]!.min = 0)],
    ["bands not ending at 100", (r) => (r.statBands.at(-1)!.max = 101)],
    ["a band with min > max", (r) => (r.statBands[0]!.max = 0)],
    ["alignment weights not summing to 10,000", (r) => (r.alignments[0]!.weight = 6000)],
    [
      "a trait wheel with 11 options",
      (r) => {
        const [removed] = r.traitWheels[0]!.options.splice(0, 1);
        r.traitWheels[0]!.options[0]!.weight += removed!.weight;
      },
    ],
    [
      "a trait wheel with 13 options",
      (r) => r.traitWheels[0]!.options.push({ id: "extra", tier: "common", weight: 0 }),
    ],
    [
      "trait option weights not summing to 10,000",
      (r) => (r.traitWheels[2]!.options[0]!.weight += 1),
    ],
    [
      "duplicate option ids within a wheel",
      (r) => (r.traitWheels[0]!.options[1]!.id = r.traitWheels[0]!.options[0]!.id),
    ],
    [
      "duplicate option ids across wheels",
      (r) => (r.traitWheels[1]!.options[0]!.id = r.traitWheels[0]!.options[0]!.id),
    ],
    ["a negative tier bonus", (r) => (r.tiers[1]!.bonus = -4)],
    ["a non-integer tier bonus", (r) => (r.tiers[1]!.bonus = 4.5)],
    ["an unknown tier on an option", (r) => (r.traitWheels[0]!.options[0]!.tier = "mythic")],
    ["a gap between rarity tiers", (r) => (r.rarities[1]!.minScore = 311)],
    ["overlapping rarity tiers", (r) => (r.rarities[1]!.minScore = 309)],
    ["rarities not covering the minimum score", (r) => (r.rarities[0]!.minScore = 7)],
    ["rarities not covering the maximum score", (r) => (r.rarities.at(-1)!.maxScore = 679)],
    ["a missing trait wheel", (r) => r.traitWheels.pop()],
    ["an extra trait wheel", (r) => r.traitWheels.push(structuredClone(r.traitWheels[0]!))],
    ["a duplicated trait wheel", (r) => (r.traitWheels[3]!.id = "power")],
    ["a missing stat", (r) => r.stats.pop()],
    ["a duplicated stat", (r) => (r.stats[5] = "strength")],
    ["an unknown stat", (r) => (r.stats[5] = "charisma")],
    ["an unknown top-level key", (r) => (r.extra = true)],
    [
      "an unknown key on an option",
      (r) => Object.assign(r.traitWheels[0]!.options[0]!, { score: 99 }),
    ],
    ["a non-slug option id", (r) => (r.traitWheels[0]!.options[0]!.id = "Ember Touch")],
  ])("%s", (_name, mutate) => {
    expect(rejects(mutate)).toBe(true);
  });
});
