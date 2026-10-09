// @vitest-environment node
import crypto from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { generateCharacter } from "@/lib/generation/generate";
import { cryptoRandom } from "@/lib/generation/random";
import { rulesV1 } from "@/lib/generation/rules-v1";

afterEach(() => vi.restoreAllMocks());

describe("production random source", () => {
  it("delegates to crypto.randomInt with the requested range", () => {
    const spy = vi.spyOn(crypto, "randomInt");
    const value = cryptoRandom.int(0, 10_000);
    expect(spy).toHaveBeenCalledWith(0, 10_000);
    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThan(10_000);
  });

  it("generates a valid character using only crypto.randomInt", () => {
    const spy = vi.spyOn(crypto, "randomInt");
    const mathRandom = vi.spyOn(Math, "random");
    const character = generateCharacter(rulesV1, cryptoRandom);
    expect(spy).toHaveBeenCalledTimes(20);
    expect(mathRandom).not.toHaveBeenCalled();
    expect(character.score).toBeGreaterThanOrEqual(6);
    expect(character.score).toBeLessThanOrEqual(680);
  });
});
