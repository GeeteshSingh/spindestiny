// @vitest-environment node
import { describe, expect, it } from "vitest";
import { reelItems, resultLabel } from "@/lib/client/reel";
import type { WheelResult } from "@/lib/client/spin-api";

const powerOptions = ["Ember touch", "Frost breath", "Stone skin", "Stormcall", "Time stutter"];

describe("resultLabel", () => {
  it.each<[WheelResult, string]>([
    [{ wheel: "alignment", kind: "alignment", alignment: "hero" }, "Hero"],
    [{ wheel: "alignment", kind: "alignment", alignment: "villain" }, "Villain"],
    [{ wheel: "luck", kind: "stat", value: 9, band: "feeble" }, "9"],
    [
      { wheel: "power", kind: "trait", optionId: "stormcall", label: "Stormcall", tier: "rare" },
      "Stormcall",
    ],
  ])("labels %j as %s", (result, label) => {
    expect(resultLabel(result)).toBe(label);
  });
});

describe("reelItems", () => {
  const cases: WheelResult[] = [
    { wheel: "alignment", kind: "alignment", alignment: "villain" },
    { wheel: "luck", kind: "stat", value: 9, band: "feeble" },
    { wheel: "strength", kind: "stat", value: 100, band: "mythic" },
    { wheel: "power", kind: "trait", optionId: "stormcall", label: "Stormcall", tier: "rare" },
  ];

  it.each(cases)("always ends on the exact server result (%j)", (result) => {
    const items = reelItems(result, powerOptions);
    expect(items.at(-1)).toBe(resultLabel(result));
    expect(items.length).toBeGreaterThanOrEqual(6);
  });

  it("is deterministic: the same result always gives the same reel", () => {
    const result: WheelResult = { wheel: "luck", kind: "stat", value: 42, band: "capable" };
    expect(reelItems(result, [])).toEqual(reelItems(result, []));
  });

  it("only shows valid values for stats (1–100) and listed options for traits", () => {
    for (let value = 1; value <= 100; value++) {
      const items = reelItems({ wheel: "luck", kind: "stat", value, band: "x" }, []);
      expect(items.every((v) => Number(v) >= 1 && Number(v) <= 100)).toBe(true);
    }
    const trait = reelItems(
      { wheel: "power", kind: "trait", optionId: "stormcall", label: "Stormcall", tier: "rare" },
      powerOptions
    );
    expect(trait.every((v) => powerOptions.includes(v))).toBe(true);
  });
});
