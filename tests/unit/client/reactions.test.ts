import { describe, expect, it } from "vitest";
import { REACTION_BANDS, STAT_FALLBACKS } from "@/config/reactions";
import { rulesV2 } from "@/lib/generation/rules-v2";
import { reactionBand, reactionsFor, selectReaction } from "@/lib/client/reactions";
import type { WheelResult } from "@/lib/sessions/view";

const STATS = rulesV2.stats;

function stat(wheel: (typeof STATS)[number], value: number): WheelResult {
  return { wheel, kind: "stat", value, band: "capable" };
}

describe("reaction bands", () => {
  it("cover 1–100 contiguously", () => {
    for (let v = 1; v <= 100; v++) expect(reactionBand(v), String(v)).toBeDefined();
    expect(REACTION_BANDS[0]!.min).toBe(1);
    expect(REACTION_BANDS.at(-1)!.max).toBe(100);
    REACTION_BANDS.forEach((b, i) => i > 0 && expect(b.min).toBe(REACTION_BANDS[i - 1]!.max + 1));
  });
});

describe("every possible result has a valid reaction", () => {
  it("every value of every stat", () => {
    for (const s of STATS)
      for (let v = 1; v <= 100; v++) {
        const r = selectReaction(stat(s, v), new Set());
        expect(r.text.trim().length, `${s}=${v}`).toBeGreaterThan(0);
        expect(r.text).not.toContain("{");
      }
  });

  it("every option of every trait wheel, with its label", () => {
    for (const wheel of rulesV2.traitWheels)
      for (const option of wheel.options) {
        const r = selectReaction(
          {
            wheel: wheel.id,
            kind: "trait",
            optionId: option.id,
            label: option.label,
            tier: option.tier,
          },
          new Set()
        );
        expect(r.text.trim().length).toBeGreaterThan(0);
        expect(r.text).not.toContain("{label}");
      }
  });

  it.each(["hero", "villain", "antihero"] as const)("alignment %s", (alignment) => {
    const r = selectReaction({ wheel: "alignment", kind: "alignment", alignment }, new Set());
    expect(r.text.length).toBeGreaterThan(0);
  });

  it("matches the result: very low strength and very high luck get their own lines", () => {
    expect(selectReaction(stat("strength", 3), new Set()).id).toMatch(/^stat:strength:abysmal:/);
    expect(selectReaction(stat("luck", 99), new Set()).id).toMatch(/^stat:luck:elite:/);
    expect(selectReaction(stat("speed", 45), new Set()).id).toMatch(/^stat-fallback:average:/);
  });
});

describe("selection", () => {
  it("is deterministic for the same result and history", () => {
    const a = selectReaction(stat("speed", 97), new Set());
    const b = selectReaction(stat("speed", 97), new Set());
    expect(a).toEqual(b);
  });

  it("avoids lines already used, then falls back, never failing", () => {
    const used = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const r = selectReaction(stat("strength", 50), used);
      expect(r.text.length).toBeGreaterThan(0);
      used.add(r.id);
    }
    // Four average fallbacks exist: the first four picks are all different.
    const firstFour = new Set<string>();
    const fresh = new Set<string>();
    for (let i = 0; i < STAT_FALLBACKS.average.length; i++) {
      const r = selectReaction(stat("stamina", 40 + i), fresh);
      firstFour.add(r.text);
      fresh.add(r.id);
    }
    expect(firstFour.size).toBe(STAT_FALLBACKS.average.length);
  });

  it("reactionsFor gives each wheel of a sequence a reaction without repeats where possible", () => {
    const results: WheelResult[] = STATS.map((s) => stat(s, 50));
    const map = reactionsFor(results);
    expect(map.size).toBe(STATS.length);
    const texts = [...map.values()].map((r) => r.text);
    // Six average stats share four average lines + stat-specific ones don't exist: at
    // least four distinct lines before any repeat is allowed.
    expect(new Set(texts).size).toBeGreaterThanOrEqual(STAT_FALLBACKS.average.length);
    // Same input, same output (refresh shows the same reactions).
    expect(reactionsFor(results)).toEqual(map);
  });
});
