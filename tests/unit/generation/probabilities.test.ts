// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { GameRules } from "@/lib/generation/rules-schema";
import { rulesV1 } from "@/lib/generation/rules-v1";
import { rarityForScore } from "@/lib/generation/scoring";

/**
 * Computes the exact score distribution from the config with integer (BigInt)
 * convolution, then checks it against the numbers published in
 * docs/GAME_RULES.md. If someone edits a weight without updating the published
 * rules, these tests fail.
 */

type Dist = { weights: bigint[]; denominator: bigint };

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function convolve(a: Dist, b: Dist): Dist {
  const weights = new Array<bigint>(a.weights.length + b.weights.length - 1).fill(0n);
  a.weights.forEach((x, i) => {
    if (x === 0n) return;
    b.weights.forEach((y, j) => {
      if (y !== 0n) weights[i + j]! += x * y;
    });
  });
  return { weights, denominator: a.denominator * b.denominator };
}

function statDistribution(rules: GameRules): Dist {
  const lcm = rules.statBands.reduce((l, b) => {
    const size = b.max - b.min + 1;
    return (l * size) / gcd(l, size);
  }, 1);
  const weights = new Array<bigint>(rules.statBands.at(-1)!.max + 1).fill(0n);
  for (const band of rules.statBands) {
    const size = band.max - band.min + 1;
    for (let v = band.min; v <= band.max; v++) weights[v] = BigInt((band.weight * lcm) / size);
  }
  return { weights, denominator: BigInt(10_000 * lcm) };
}

function traitDistribution(rules: GameRules, wheelIndex: number): Dist {
  const bonus = new Map(rules.tiers.map((t) => [t.id, t.bonus]));
  const max = Math.max(...rules.tiers.map((t) => t.bonus));
  const weights = new Array<bigint>(max + 1).fill(0n);
  for (const option of rules.traitWheels[wheelIndex]!.options) {
    weights[bonus.get(option.tier)!]! += BigInt(option.weight);
  }
  return { weights, denominator: 10_000n };
}

function scoreDistribution(rules: GameRules): Dist {
  let dist: Dist = { weights: [1n], denominator: 1n };
  const stat = statDistribution(rules);
  for (let i = 0; i < rules.stats.length; i++) dist = convolve(dist, stat);
  for (let i = 0; i < rules.traitWheels.length; i++) {
    dist = convolve(dist, traitDistribution(rules, i));
  }
  return dist;
}

/** round(numerator / denominator * scale) using integer arithmetic. */
function scaled(numerator: bigint, denominator: bigint, scale: bigint): bigint {
  return (2n * numerator * scale + denominator) / (2n * denominator);
}

const dist = scoreDistribution(rulesV1);
const total = dist.weights.reduce((s, w) => s + w, 0n);

describe("exact score distribution for rules v1", () => {
  it("is a complete probability distribution", () => {
    expect(total).toBe(dist.denominator);
  });

  it("only produces scores from 6 to 680", () => {
    const possible = dist.weights.flatMap((w, score) => (w > 0n ? [score] : []));
    expect(possible[0]).toBe(6);
    expect(possible.at(-1)).toBe(680);
  });

  it("has a mean score of exactly 295.02", () => {
    const sum = dist.weights.reduce((s, w, score) => s + w * BigInt(score), 0n);
    expect(sum * 100n).toBe(29_502n * dist.denominator);
  });

  it("matches the published rarity probabilities to 4 decimal places", () => {
    const byRarity = new Map<string, bigint>();
    dist.weights.forEach((w, score) => {
      if (w === 0n) return;
      const rarity = rarityForScore(rulesV1, score);
      byRarity.set(rarity, (byRarity.get(rarity) ?? 0n) + w);
    });
    // Percent with 4 decimals, i.e. probability × 10^6.
    const published = {
      common: 595_464n,
      uncommon: 217_952n,
      rare: 143_156n,
      epic: 35_024n,
      legendary: 8_405n,
    };
    for (const [rarity, expected] of Object.entries(published)) {
      expect(scaled(byRarity.get(rarity)!, dist.denominator, 1_000_000n), rarity).toBe(expected);
    }
    expect([...byRarity.values()].reduce((s, w) => s + w, 0n)).toBe(dist.denominator);
  });

  it("matches the published boundary-score probabilities to 5 decimal places", () => {
    // Percent with 5 decimals, i.e. probability × 10^7.
    const published: Record<number, bigint> = {
      309: 62_952n,
      310: 62_700n,
      349: 43_964n,
      350: 43_343n,
      399: 15_565n,
      400: 15_139n,
      439: 4_047n,
      440: 3_887n,
    };
    for (const [score, expected] of Object.entries(published)) {
      expect(scaled(dist.weights[Number(score)]!, dist.denominator, 10_000_000n), score).toBe(
        expected
      );
    }
  });

  it("worked example: 24.33% of characters score 338 or more", () => {
    const atLeast = dist.weights.slice(338).reduce((s, w) => s + w, 0n);
    expect(scaled(atLeast, dist.denominator, 10_000n)).toBe(2_433n);
  });
});
