// @vitest-environment node
import { describe, expect, it } from "vitest";
import { generateCharacter } from "@/lib/generation/generate";
import { rulesHash, scoringFingerprint } from "@/lib/generation/rules-hash";
import { parseGameRules } from "@/lib/generation/rules-schema";
import { rulesV1 } from "@/lib/generation/rules-v1";
import { seededRandom } from "../../helpers/random";

/**
 * Locked hash of rules version 1. If this test fails, a scoring-relevant field
 * changed. Do not update the value: create a new rules version instead and get
 * the season decision approved (docs/GAME_RULES.md, "Changing the rules").
 */
const RULES_V1_HASH = "562b54ee67460e237829460cc1e667d590adae6e9b903bd1688587007b693206";

function variant(mutate: (rules: ReturnType<typeof clone>) => void) {
  const rules = clone();
  mutate(rules);
  return rulesHash(parseGameRules(rules));
}

function clone() {
  return structuredClone(rulesV1) as unknown as {
    statBands: { label: string; weight: number }[];
    alignments: { label: string }[];
    tiers: { label: string; bonus: number }[];
    traitWheels: { label: string; options: { id: string; label: string; weight: number }[] }[];
    rarities: { label: string; minScore: number; maxScore: number }[];
    version: number;
  };
}

describe("rules hash", () => {
  it("matches the locked v1 snapshot", () => {
    expect(rulesHash(rulesV1)).toBe(RULES_V1_HASH);
  });

  it("is a 64-character SHA-256 hex digest", () => {
    expect(rulesHash(rulesV1)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("ignores labels (cosmetic changes)", () => {
    expect(
      variant((r) => {
        r.statBands[0]!.label = "Weak";
        r.alignments[0]!.label = "Champion";
        r.tiers[0]!.label = "Plain";
        r.traitWheels[0]!.label = "Main power";
        r.traitWheels[0]!.options[0]!.label = "Ember grasp";
        r.rarities[0]!.label = "Ordinary";
      })
    ).toBe(RULES_V1_HASH);
  });

  it.each<[string, (r: ReturnType<typeof clone>) => void]>([
    [
      "a band weight",
      (r) => {
        r.statBands[0]!.weight -= 100;
        r.statBands[1]!.weight += 100;
      },
    ],
    [
      "an option weight",
      (r) => {
        r.traitWheels[0]!.options[0]!.weight -= 10;
        r.traitWheels[0]!.options[1]!.weight += 10;
      },
    ],
    ["an option id", (r) => (r.traitWheels[0]!.options[0]!.id = "ember-grasp")],
    ["a tier bonus", (r) => (r.tiers[1]!.bonus = 5)],
    [
      "a rarity threshold",
      (r) => {
        r.rarities[0]!.maxScore = 310;
        r.rarities[1]!.minScore = 311;
      },
    ],
    ["the version", (r) => (r.version = 2)],
  ])("changes when %s changes", (_name, mutate) => {
    expect(variant(mutate)).not.toBe(RULES_V1_HASH);
  });

  it("does not include name lists", () => {
    const custom = { titles: ["Envoy"], givenNames: ["Vessa"], epithets: ["Quiet"] };
    const character = generateCharacter(rulesV1, seededRandom(3), custom);
    expect(character.name).toBe("Envoy Vessa the Quiet");
    expect(character.rulesHash).toBe(RULES_V1_HASH);
    expect(JSON.stringify(scoringFingerprint(rulesV1))).not.toContain("Ashveil");
  });
});
