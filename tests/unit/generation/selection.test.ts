// @vitest-environment node
import { describe, expect, it } from "vitest";
import { drawInt } from "@/lib/generation/random";
import { rulesV1 } from "@/lib/generation/rules-v1";
import { pickTraitOption, pickWeighted, rollStat } from "@/lib/generation/select";
import { scriptedRandom } from "../../helpers/random";

describe("stat band selection boundaries (docs/TEST_STRATEGY.md)", () => {
  it.each([
    [0, "feeble"],
    [1499, "feeble"],
    [1500, "ordinary"],
    [3999, "ordinary"],
    [4000, "capable"],
    [6999, "capable"],
    [7000, "strong"],
    [8999, "strong"],
    [9000, "exceptional"],
    [9799, "exceptional"],
    [9800, "mythic"],
    [9999, "mythic"],
  ])("draw %i selects %s", (r, band) => {
    const { rng, calls } = scriptedRandom([r]);
    expect(pickWeighted(rulesV1.statBands, rng).id).toBe(band);
    expect(calls).toEqual([[0, 10_000]]);
  });
});

describe("value within a band", () => {
  it.each(rulesV1.statBands.map((b) => [b.id, b.min, b.max] as const))(
    "%s: requests [min, max + 1) and reaches both ends",
    (_id, min, max) => {
      const band = rulesV1.statBands.find((b) => b.min === min)!;
      const bandDraw = rulesV1.statBands
        .slice(0, rulesV1.statBands.indexOf(band))
        .reduce((s, b) => s + b.weight, 0);

      for (const value of [min, max]) {
        const { rng, calls } = scriptedRandom([bandDraw, value]);
        expect(rollStat(rulesV1, rng)).toEqual({ value, bandId: band.id });
        expect(calls[1]).toEqual([min, max + 1]);
      }
    }
  );

  it("can never produce 0 or 101", () => {
    expect(() => rollStat(rulesV1, scriptedRandom([0, 0]).rng)).toThrow(RangeError);
    expect(() => rollStat(rulesV1, scriptedRandom([9999, 101]).rng)).toThrow(RangeError);
  });
});

describe("trait tier selection boundaries", () => {
  const power = rulesV1.traitWheels.find((w) => w.id === "power")!;
  it.each([
    [0, 0, "common"],
    [999, 0, "common"],
    [1000, 1, "common"],
    [5000, 5, "common"],
    [5999, 5, "common"],
    [6000, 6, "uncommon"],
    [6899, 6, "uncommon"],
    [6900, 7, "uncommon"],
    [8699, 8, "uncommon"],
    [8700, 9, "rare"],
    [9249, 9, "rare"],
    [9250, 10, "rare"],
    [9799, 10, "rare"],
    [9800, 11, "legendary"],
    [9999, 11, "legendary"],
  ])("draw %i selects option %i (%s)", (r, index, tier) => {
    const { rng } = scriptedRandom([r]);
    const option = pickTraitOption(rulesV1, "power", rng);
    expect(option).toBe(power.options[index]);
    expect(option.tier).toBe(tier);
  });

  it("applies the same boundaries on every trait wheel", () => {
    for (const wheel of rulesV1.traitWheels) {
      const tiers = [5999, 6000, 8699, 8700, 9799, 9800].map(
        (r) => pickTraitOption(rulesV1, wheel.id, scriptedRandom([r]).rng).tier
      );
      expect(tiers).toEqual(["common", "uncommon", "uncommon", "rare", "rare", "legendary"]);
    }
  });
});

describe("alignment selection", () => {
  it.each([
    [0, "hero"],
    [4999, "hero"],
    [5000, "villain"],
    [9999, "villain"],
  ])("draw %i selects %s", (r, alignment) => {
    expect(pickWeighted(rulesV1.alignments, scriptedRandom([r]).rng).id).toBe(alignment);
  });
});

describe("random source contract", () => {
  it.each([[10_000], [-1], [1.5], [Number.NaN]])("rejects a draw of %s", (bad) => {
    expect(() => drawInt(scriptedRandom([bad]).rng, 0, 10_000)).toThrow(RangeError);
  });

  it("rejects empty or weightless lists", () => {
    expect(() => pickWeighted([], scriptedRandom([0]).rng)).toThrow(RangeError);
    expect(() => pickWeighted([{ weight: 0 }], scriptedRandom([0]).rng)).toThrow(RangeError);
  });
});
