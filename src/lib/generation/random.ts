import crypto from "node:crypto";

/**
 * A source of uniformly distributed integers. Generation code takes one as a
 * parameter so tests can inject a deterministic source.
 */
export interface RandomSource {
  /** Returns an integer in [min, maxExclusive). */
  int(min: number, maxExclusive: number): number;
}

/**
 * Production source: Node's CSPRNG. `crypto.randomInt` uses rejection sampling,
 * so every value in the range is equally likely. Never use `Math.random` for
 * game outcomes.
 */
export const cryptoRandom: RandomSource = {
  int: (min, maxExclusive) => crypto.randomInt(min, maxExclusive),
};

/** Calls `rng.int` and rejects anything a correct source could not return. */
export function drawInt(rng: RandomSource, min: number, maxExclusive: number): number {
  const value = rng.int(min, maxExclusive);
  if (!Number.isInteger(value) || value < min || value >= maxExclusive) {
    throw new RangeError(`Random source returned ${value}, outside [${min}, ${maxExclusive})`);
  }
  return value;
}
