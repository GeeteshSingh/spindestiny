import type { RandomSource } from "@/lib/generation/random";

/**
 * Deterministic source for tests only (never production). sfc32 generator with
 * rejection sampling, so integers are unbiased like crypto.randomInt.
 */
export function seededRandom(seed: number): RandomSource {
  let a = 0x9e3779b9;
  let b = 0x243f6a88;
  let c = 0xb7e15162;
  let d = seed >>> 0;
  const next = () => {
    a >>>= 0;
    b >>>= 0;
    c >>>= 0;
    d >>>= 0;
    const t = (a + b + d) >>> 0;
    d = (d + 1) >>> 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) >>> 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) >>> 0;
    return t;
  };
  for (let i = 0; i < 15; i++) next();
  return {
    int(min, maxExclusive) {
      const range = maxExclusive - min;
      const limit = Math.floor(2 ** 32 / range) * range;
      let x = next();
      while (x >= limit) x = next();
      return min + (x % range);
    },
  };
}

/** Returns the given values in order and records every requested range. */
export function scriptedRandom(values: number[]) {
  const calls: Array<[number, number]> = [];
  let i = 0;
  const rng: RandomSource = {
    int(min, maxExclusive) {
      calls.push([min, maxExclusive]);
      if (i >= values.length)
        throw new Error(`scriptedRandom exhausted after ${values.length} draws`);
      return values[i++]!;
    },
  };
  return { rng, calls, remaining: () => values.length - i };
}

/** Wraps a source and records every requested range. */
export function recordingRandom(inner: RandomSource) {
  const calls: Array<[number, number]> = [];
  const rng: RandomSource = {
    int(min, maxExclusive) {
      calls.push([min, maxExclusive]);
      return inner.int(min, maxExclusive);
    },
  };
  return { rng, calls };
}

/** Pearson's chi-square statistic for observed counts against expected probabilities. */
export function chiSquare(observed: number[], expectedProbabilities: number[]): number {
  const n = observed.reduce((s, x) => s + x, 0);
  return observed.reduce((stat, o, i) => {
    const e = n * expectedProbabilities[i]!;
    return stat + (o - e) ** 2 / e;
  }, 0);
}

/** Chi-square critical values at alpha = 0.001 (upper tail), from standard tables. */
export const CHI_SQUARE_CRITICAL_0_001: Record<number, number> = {
  1: 10.828,
  2: 13.816,
  5: 20.515,
  11: 31.264,
  23: 49.728,
  47: 82.72,
  99: 148.23,
};

/** Integers summing to `total`, each within [min, max], spread as evenly as possible. */
export function spread(total: number, count: number, min = 1, max = 100): number[] {
  if (total < count * min || total > count * max) throw new Error("impossible spread");
  const base = Math.floor(total / count);
  const values = Array.from({ length: count }, (_, i) => base + (i < total % count ? 1 : 0));
  return values;
}
