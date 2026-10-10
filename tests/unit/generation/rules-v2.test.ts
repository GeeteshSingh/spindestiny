import { describe, expect, it } from "vitest";
import { generateCharacter } from "@/lib/generation/generate";
import { CURRENT_RULES, rulesForVersion } from "@/lib/generation/rules";
import { rulesHash, scoringFingerprint } from "@/lib/generation/rules-hash";
import { parseGameRules } from "@/lib/generation/rules-schema";
import { rulesV1 } from "@/lib/generation/rules-v1";
import { rulesV2 } from "@/lib/generation/rules-v2";
import { pickWeighted } from "@/lib/generation/select";
import type { RandomSource } from "@/lib/generation/random";
import { CHI_SQUARE_CRITICAL_0_001, chiSquare, seededRandom } from "../../helpers/random";

const RULES_V1_HASH = "562b54ee67460e237829460cc1e667d590adae6e9b903bd1688587007b693206";

function assertFits(observed: number[], probabilities: number[], label: string) {
  const critical = CHI_SQUARE_CRITICAL_0_001[observed.length - 1]!;
  const stat = chiSquare(observed, probabilities);
  expect(stat, `${label}: chi-square ${stat.toFixed(2)}`).toBeLessThan(critical);
}

/** Rules version 2 (ADR-026, approved 2026-10-10 with Option A: season 1). */

describe("rules v2", () => {
  it("is version 2 with Hero 40% / Villain 40% / Antihero 20%", () => {
    expect(rulesV2.version).toBe(2);
    expect(rulesV2.alignments.map((a) => [a.id, a.weight])).toEqual([
      ["hero", 4000],
      ["villain", 4000],
      ["antihero", 2000],
    ]);
  });

  it("changes nothing but the version and alignments", () => {
    const { alignments: a1, version: v1, ...rest1 } = scoringFingerprint(rulesV1);
    const { alignments: a2, version: v2, ...rest2 } = scoringFingerprint(rulesV2);
    expect(rest2).toEqual(rest1);
    expect([v1, v2]).toEqual([1, 2]);
    expect(a2).not.toEqual(a1);
    // Labels too (stats, bands, tiers, traits, rarities).
    const shared = (r: object) =>
      Object.fromEntries(Object.entries(r).filter(([k]) => k !== "alignments" && k !== "version"));
    expect(shared(rulesV2)).toEqual(shared(rulesV1));
  });

  it("has its own hash; the v1 hash is unchanged", () => {
    expect(rulesHash(rulesV1)).toBe(RULES_V1_HASH);
    expect(rulesHash(rulesV2)).not.toBe(rulesHash(rulesV1));
    expect(rulesHash(rulesV2)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("v1 still declares only hero and villain", () => {
    expect(rulesV1.alignments.map((a) => a.id)).toEqual(["hero", "villain"]);
  });

  it.each([
    [0, "hero"],
    [3999, "hero"],
    [4000, "villain"],
    [7999, "villain"],
    [8000, "antihero"],
    [9999, "antihero"],
  ])("draw %i selects %s (exact boundaries)", (draw, id) => {
    const rng = { int: () => draw } as unknown as RandomSource;
    expect(pickWeighted(rulesV2.alignments, rng).id).toBe(id);
  });

  it("alignment frequencies fit 40/40/20 (chi-square, fixed seed)", () => {
    const rng = seededRandom(20261010);
    const counts = [0, 0, 0];
    const index = { hero: 0, villain: 1, antihero: 2 } as const;
    for (let i = 0; i < 200_000; i++)
      counts[index[pickWeighted(rulesV2.alignments, rng).id as keyof typeof index]]!++;
    assertFits(counts, [0.4, 0.4, 0.2], "alignment v2");
  });

  it("generates characters stamped with version 2 and its hash", () => {
    const c = generateCharacter(rulesV2, seededRandom(7));
    expect(c.rulesVersion).toBe(2);
    expect(c.rulesHash).toBe(rulesHash(rulesV2));
    expect(["hero", "villain", "antihero"]).toContain(c.alignment);
  });

  it("v2 stats, traits and score are drawn exactly like v1 after the alignment draw", () => {
    // Same seed: the alignment draw consumes one value in both versions, so everything
    // after it (stats, traits, name, score, rarity) is identical.
    for (const seed of [1, 2, 3, 42, 99]) {
      const a = generateCharacter(rulesV1, seededRandom(seed));
      const b = generateCharacter(rulesV2, seededRandom(seed));
      expect({ ...b, alignment: a.alignment, rulesVersion: 1, rulesHash: a.rulesHash }).toEqual(a);
    }
  });
});

describe("rules registry", () => {
  it("new sessions use v2", () => {
    expect(CURRENT_RULES).toBe(rulesV2);
  });

  it("resolves each stored version to its own rules", () => {
    expect(rulesForVersion(1)).toBe(rulesV1);
    expect(rulesForVersion(2)).toBe(rulesV2);
    expect(() => rulesForVersion(3)).toThrow(/rules version 3/);
  });
});

describe("rules schema with three alignments", () => {
  it("rejects configs without both hero and villain", () => {
    const config = structuredClone(rulesV2) as unknown as { alignments: unknown[] };
    config.alignments = [
      { id: "hero", label: "Hero", weight: 8000 },
      { id: "antihero", label: "Antihero", weight: 2000 },
    ];
    expect(() => parseGameRules(config)).toThrow(/hero and villain/);
  });

  it("rejects alignment weights not summing to 10,000", () => {
    const config = structuredClone(rulesV2) as unknown as { alignments: { weight: number }[] };
    config.alignments[2]!.weight = 2500;
    expect(() => parseGameRules(config)).toThrow(/alignment weights/);
  });
});
