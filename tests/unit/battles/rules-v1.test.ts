// @vitest-environment node
import { describe, expect, it } from "vitest";
import { chooseAction } from "@/lib/battles/action-policy";
import { attackDamage, initiative, maxHealth, resolveVictory } from "@/lib/battles/rules-v1";
import { state } from "../../helpers/battle-fixtures";

describe("battle-v1 health and damage", () => {
  it.each([
    [1, 101],
    [2, 101],
    [3, 102],
    [50, 125],
    [99, 150],
    [100, 150],
  ])("durability %i starts with %i HP", (durability, hp) => expect(maxHealth(durability)).toBe(hp));

  it.each([
    [1, 100, false, 1],
    [1, 100, true, 1],
    [100, 1, false, 26],
    [100, 1, true, 13],
    [50, 50, false, 12],
    [50, 50, true, 6],
    [45, 50, false, 11],
    [45, 50, true, 6],
    [4, 12, false, 5],
    [5, 12, false, 6],
    [5, 11, false, 7],
  ])(
    "strength %i vs durability %i, guarded %s gives %i damage",
    (strength, durability, guard, damage) => {
      expect(attackDamage(strength as number, durability as number, guard as boolean)).toBe(damage);
    }
  );
});

describe("initiative", () => {
  it.each([
    [60, 50, "HERO"],
    [50, 60, "VILLAIN"],
    [50, 50, "HERO"],
  ] as const)("speeds %i/%i give %s first", (heroSpeed, villainSpeed, first) => {
    const hero = state("HERO", { stats: { ...state("HERO").stats, speed: heroSpeed } });
    const villain = state("VILLAIN", { stats: { ...state("VILLAIN").stats, speed: villainSpeed } });
    expect(initiative(hero, villain)).toEqual(
      first === "HERO" ? ["HERO", "VILLAIN"] : ["VILLAIN", "HERO"]
    );
  });
});

describe("guard policy", () => {
  it.each([
    [36, "ATTACK"],
    [35, "GUARD"],
    [34, "GUARD"],
  ] as const)("HP %i of 100 selects %s at the exact threshold", (hp, action) =>
    expect(chooseAction(state("HERO", { hp, maxHP: 100 }))).toBe(action)
  );
  it("compares the ratio without rounding the threshold", () => {
    expect(chooseAction(state("HERO", { hp: 35, maxHP: 101 }))).toBe("GUARD");
    expect(chooseAction(state("HERO", { hp: 36, maxHP: 101 }))).toBe("ATTACK");
  });
  it("does not stack guards", () => {
    expect(chooseAction(state("HERO", { hp: 10, guardActive: true }))).toBe("ATTACK");
  });
  it("attacks after a consumed guard and can guard after that attack", () => {
    expect(chooseAction(state("HERO", { hp: 10, lastAction: "GUARD" }))).toBe("ATTACK");
    expect(chooseAction(state("HERO", { hp: 10, lastAction: "ATTACK" }))).toBe("GUARD");
  });
  it("cannot choose an action for a dead fighter", () => {
    expect(() => chooseAction(state("HERO", { hp: 0 }))).toThrow(RangeError);
  });
});

describe("terminal winner resolution", () => {
  it.each(["HERO", "VILLAIN"] as const)("recognizes %s knockout victory before ratio", (winner) => {
    const hero = state("HERO", { hp: winner === "HERO" ? 1 : 0 });
    const villain = state("VILLAIN", { hp: winner === "VILLAIN" ? 1 : 0 });
    expect(resolveVictory(hero, villain)).toEqual({ winnerSide: winner, victoryReason: "KO" });
  });
  it("compares health percentage rather than raw HP", () => {
    expect(
      resolveVictory(
        state("HERO", { hp: 60, maxHP: 150 }),
        state("VILLAIN", { hp: 50, maxHP: 100 })
      )
    ).toEqual({ winnerSide: "VILLAIN", victoryReason: "HP_RATIO" });
  });
  it.each([
    ["durability", "DURABILITY_TIE"],
    ["strength", "STRENGTH_TIE"],
    ["speed", "SPEED_TIE"],
  ] as const)("breaks equal ratios by %s", (stat, victoryReason) => {
    for (const side of ["HERO", "VILLAIN"] as const) {
      const hero = state("HERO", {
        stats: { ...state("HERO").stats, [stat]: side === "HERO" ? 51 : 50 },
      });
      const villain = state("VILLAIN", {
        stats: { ...state("VILLAIN").stats, [stat]: side === "VILLAIN" ? 51 : 50 },
      });
      expect(resolveVictory(hero, villain)).toEqual({ winnerSide: side, victoryReason });
    }
  });
  it("uses the first unequal attribute in the approved order", () => {
    const hero = state("HERO", {
      stats: { ...state("HERO").stats, durability: 51, strength: 1, speed: 1 },
    });
    const villain = state("VILLAIN", {
      stats: { ...state("VILLAIN").stats, strength: 100, speed: 100 },
    });
    expect(resolveVictory(hero, villain)).toEqual({
      winnerSide: "HERO",
      victoryReason: "DURABILITY_TIE",
    });
  });
  it("uses Hero as the final stable tie-break", () => {
    expect(resolveVictory(state("HERO"), state("VILLAIN"))).toEqual({
      winnerSide: "HERO",
      victoryReason: "SIDE_TIE",
    });
  });
});
