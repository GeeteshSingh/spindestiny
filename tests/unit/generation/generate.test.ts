// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { generateCharacter } from "@/lib/generation/generate";
import { MAX_NAME_LENGTH, NAME_PATTERN, nameListsV1 } from "@/lib/generation/names";
import { rulesHash } from "@/lib/generation/rules-hash";
import { rulesV1 } from "@/lib/generation/rules-v1";
import { rarityForScore } from "@/lib/generation/scoring";
import { recordingRandom, scriptedRandom, seededRandom } from "../../helpers/random";

afterEach(() => vi.restoreAllMocks());

const optionTier = new Map<string, string>(
  rulesV1.traitWheels.flatMap((w) => w.options.map((o) => [`${w.id}:${o.id}`, o.tier] as const))
);
const BONUS = { common: 0, uncommon: 4, rare: 10, legendary: 20 } as const;

describe("generateCharacter", () => {
  it("is reproducible: the same seed gives an identical character", () => {
    expect(generateCharacter(rulesV1, seededRandom(42))).toEqual(
      generateCharacter(rulesV1, seededRandom(42))
    );
  });

  it("depends only on the random source", () => {
    expect(generateCharacter(rulesV1, seededRandom(1))).not.toEqual(
      generateCharacter(rulesV1, seededRandom(2))
    );
  });

  it("draws in the documented order: alignment, 6 × (band, value), 4 traits, 3 name parts", () => {
    const { rng, calls } = recordingRandom(seededRandom(7));
    const character = generateCharacter(rulesV1, rng);
    expect(calls).toHaveLength(1 + 12 + 4 + 3);
    expect(calls[0]).toEqual([0, 10_000]);
    rulesV1.stats.forEach((stat, i) => {
      const band = rulesV1.statBands.find((b) => b.id === character.statBands[stat])!;
      expect(calls[1 + i * 2]).toEqual([0, 10_000]);
      expect(calls[2 + i * 2]).toEqual([band.min, band.max + 1]);
    });
    expect(calls.slice(13, 17)).toEqual(Array(4).fill([0, 10_000]));
    expect(calls.slice(17)).toEqual([
      [0, nameListsV1.titles.length],
      [0, nameListsV1.givenNames.length],
      [0, nameListsV1.epithets.length],
    ]);
  });

  it("reproduces the worked example from docs/GAME_RULES.md", () => {
    // prettier-ignore
    const { rng, remaining } = scriptedRandom([
      0, // alignment → hero
      7000, 72, // strength: Strong band, 72
      4000, 58, // speed: Capable, 58
      1500, 34, // intelligence: Ordinary, 34
      9000, 88, // durability: Exceptional, 88
      7000, 63, // stamina: Strong, 63
      0, 9, // luck: Feeble, 9
      8700, // power → Stormcall (Rare)
      0, // ability → Night sight (Common)
      6000, // weapon → Tide-iron glaive (Uncommon)
      1000, // companion → Lantern owl (Common)
      0, 0, 0, // Captain, Ashveil, Unbending
    ]);
    const character = generateCharacter(rulesV1, rng);
    expect(remaining()).toBe(0);
    expect(character).toEqual({
      rulesVersion: 1,
      rulesHash: rulesHash(rulesV1),
      name: "Captain Ashveil the Unbending",
      alignment: "hero",
      stats: { strength: 72, speed: 58, intelligence: 34, durability: 88, stamina: 63, luck: 9 },
      statBands: {
        strength: "strong",
        speed: "capable",
        intelligence: "ordinary",
        durability: "exceptional",
        stamina: "strong",
        luck: "feeble",
      },
      traits: {
        power: { optionId: "stormcall", tier: "rare" },
        ability: { optionId: "night-sight", tier: "common" },
        weapon: { optionId: "tide-iron-glaive", tier: "uncommon" },
        companion: { optionId: "lantern-owl", tier: "common" },
      },
      statTotal: 324,
      traitBonus: 14,
      score: 338,
      rarity: "uncommon",
    });
  });

  it("never calls Math.random", () => {
    const spy = vi.spyOn(Math, "random");
    generateCharacter(rulesV1, seededRandom(9));
    expect(spy).not.toHaveBeenCalled();
  });

  // Large sample: allow more than the default 5s on slow CI machines.
  it("100,000 generated characters all satisfy the rules", { timeout: 60_000 }, () => {
    const rng = seededRandom(20261010);
    const hash = rulesHash(rulesV1);
    for (let i = 0; i < 100_000; i++) {
      const c = generateCharacter(rulesV1, rng);
      const stats = Object.values(c.stats);
      expect(stats).toHaveLength(6);
      for (const [stat, value] of Object.entries(c.stats)) {
        const band = rulesV1.statBands.find(
          (b) => b.id === c.statBands[stat as keyof typeof c.statBands]
        )!;
        if (!Number.isInteger(value) || value < band.min || value > band.max) {
          throw new Error(`${stat}=${value} outside band ${band.id} in character ${i}`);
        }
      }
      let bonus = 0;
      for (const [wheel, trait] of Object.entries(c.traits)) {
        const tier = optionTier.get(`${wheel}:${trait.optionId}`);
        if (tier !== trait.tier) throw new Error(`unknown option ${wheel}:${trait.optionId}`);
        bonus += BONUS[trait.tier];
      }
      const statTotal = stats.reduce((s, v) => s + v, 0);
      if (
        c.statTotal !== statTotal ||
        c.traitBonus !== bonus ||
        c.score !== statTotal + bonus ||
        c.score < 6 ||
        c.score > 680 ||
        c.rarity !== rarityForScore(rulesV1, c.score) ||
        (c.alignment !== "hero" && c.alignment !== "villain") ||
        !NAME_PATTERN.test(c.name) ||
        c.name.length > MAX_NAME_LENGTH ||
        c.rulesHash !== hash ||
        c.rulesVersion !== 1
      ) {
        throw new Error(`character ${i} breaks the rules: ${JSON.stringify(c)}`);
      }
    }
  });
});
