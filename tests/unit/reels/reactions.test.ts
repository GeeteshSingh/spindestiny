// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  REEL_HOOKS,
  REEL_REACTION_RULES,
  REEL_REACTION_THRESHOLDS,
  REEL_VERDICT_FALLBACKS,
} from "@/config/reel-reactions";
import { rulesForVersion } from "@/lib/generation/rules";
import { rulesV2 } from "@/lib/generation/rules-v2";
import { replayEvents, type ReplayedCharacter } from "@/lib/reels/events";
import {
  COMMENT_MAX_LENGTH,
  TRIGGERS,
  fillTemplate,
  matchingRules,
  selectReelReactions,
  validComment,
  withCommentary,
  type CommentaryProvider,
} from "@/lib/reels/reactions";
import { characterRow, eventRows } from "../../helpers/reel-fixtures";

function replayed(seed: number): ReplayedCharacter {
  const result = replayEvents(eventRows(characterRow(rulesV2, seed)), rulesForVersion);
  if (!result.ok) throw new Error(result.reason);
  return result.character;
}
const tweak = (c: ReplayedCharacter, patch: Partial<ReplayedCharacter>): ReplayedCharacter => ({
  ...c,
  ...patch,
});

describe("reaction catalogue (Phase 12)", () => {
  it("every rule has a trigger and approved templates; ids are unique", () => {
    const ids = [
      ...REEL_HOOKS,
      ...REEL_VERDICT_FALLBACKS,
      ...REEL_REACTION_RULES.flatMap((r) => r.templates),
    ].map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const rule of REEL_REACTION_RULES) {
      expect(TRIGGERS[rule.id], rule.id).toBeTypeOf("function");
      expect(rule.templates.length, rule.id).toBeGreaterThan(0);
    }
  });

  it("covers every requested category", () => {
    const categories = new Set(REEL_REACTION_RULES.map((r) => r.category));
    for (const c of [
      "extremely_weak",
      "very_low_luck",
      "high_strength",
      "extremely_fast",
      "overpowered",
      "legendary_pet_weak_stats",
      "strong_stats_terrible_weapon",
      "contradictory",
      "balanced",
    ])
      expect(categories.has(c as never), c).toBe(true);
  });

  it("filled lines stay short enough for a caption and have no unfilled placeholders", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const c = replayed(seed);
      for (const t of [
        ...REEL_HOOKS,
        ...REEL_VERDICT_FALLBACKS,
        ...REEL_REACTION_RULES.flatMap((r) => r.templates),
      ]) {
        const text = fillTemplate(t.text, c);
        expect(text, t.id).not.toMatch(/\{\w+\}/);
        expect(text.length, t.id).toBeLessThanOrEqual(110);
      }
    }
  });

  it("hooks never reveal a result", () => {
    for (const hook of REEL_HOOKS) expect(hook.text).not.toMatch(/\{|hero|villain|legendary/i);
  });
});

describe("triggers", () => {
  const c = replayed(5);
  const stats = (s: Partial<ReplayedCharacter["stats"]>) => ({ ...c.stats, ...s });
  const t = REEL_REACTION_THRESHOLDS;
  const ruleIds = (x: ReplayedCharacter) => matchingRules(x).map((r) => r.id);

  it("detects the categories from the brief", () => {
    expect(ruleIds(tweak(c, { statTotal: t.weakTotal }))).toContain("extremely_weak");
    expect(ruleIds(tweak(c, { stats: stats({ luck: 3 }) }))).toContain("very_low_luck");
    expect(ruleIds(tweak(c, { stats: stats({ strength: 95 }) }))).toContain("high_strength");
    expect(ruleIds(tweak(c, { stats: stats({ speed: 99 }) }))).toContain("extremely_fast");
    expect(ruleIds(tweak(c, { rarity: "legendary" }))).toContain("overpowered");
    expect(
      ruleIds(
        tweak(c, {
          statTotal: 200,
          traits: { ...c.traits, companion: { ...c.traits.companion, tier: "legendary" } },
        })
      )
    ).toContain("legendary_pet_weak_stats");
    expect(
      ruleIds(
        tweak(c, {
          statTotal: 420,
          traits: { ...c.traits, weapon: { ...c.traits.weapon, tier: "common" } },
        })
      )
    ).toContain("strong_stats_terrible_weapon");
    expect(ruleIds(tweak(c, { stats: stats({ strength: 92, durability: 4 }) }))).toContain(
      "glass_cannon"
    );
    const flat = {
      strength: 50,
      speed: 52,
      intelligence: 48,
      durability: 55,
      stamina: 45,
      luck: 50,
    };
    expect(ruleIds(tweak(c, { stats: flat }))).toContain("balanced");
  });

  it("ranks by priority, then id", () => {
    const rules = matchingRules(
      tweak(c, { rarity: "legendary", stats: stats({ strength: 95, luck: 2 }) })
    );
    const priorities = rules.map((r) => r.priority);
    expect(priorities).toEqual([...priorities].sort((a, b) => b - a));
    expect(rules[0]!.id).toBe("overpowered");
  });
});

describe("selection", () => {
  it("is deterministic for the same facts and history", () => {
    const c = replayed(11);
    expect(selectReelReactions(c, [])).toEqual(selectReelReactions(c, []));
  });

  it("returns a hook and 1–2 verdicts from different categories, never repeating a template", () => {
    for (let seed = 1; seed <= 80; seed++) {
      const r = selectReelReactions(replayed(seed), []);
      expect(r.verdict.length).toBeGreaterThanOrEqual(1);
      expect(r.verdict.length).toBeLessThanOrEqual(2);
      const ids = [r.hook.id, ...r.verdict.map((v) => v.id)];
      expect(new Set(ids).size).toBe(ids.length);
      const categories = r.verdict.map(
        (v) => REEL_REACTION_RULES.find((rule) => rule.id === v.ruleId)?.category ?? v.ruleId
      );
      expect(new Set(categories).size).toBe(categories.length);
    }
  });

  it("skips templates used by recent reels while alternatives exist (cooldown)", () => {
    const c = replayed(11);
    const first = selectReelReactions(c, []);
    const second = selectReelReactions(c, [[first.hook.id, ...first.verdict.map((v) => v.id)]]);
    expect(second.hook.id).not.toBe(first.hook.id);
    // Beyond the cooldown window, a template may come back.
    const old = Array.from({ length: REEL_REACTION_THRESHOLDS.cooldownReels }, () => ["x"]);
    const third = selectReelReactions(c, [...old, [first.hook.id]]);
    expect(third.hook.id).toBe(first.hook.id);
  });

  it("varies the hook across characters", () => {
    const hooks = new Set(
      Array.from({ length: 40 }, (_, i) => selectReelReactions(replayed(i + 1), []).hook.id)
    );
    expect(hooks.size).toBeGreaterThan(1);
  });
});

describe("optional AI commentary", () => {
  const c = replayed(4);
  const fallback = { id: "hero:0", ruleId: "hero", text: "Template line." };
  const provider = (impl: CommentaryProvider["comment"]): CommentaryProvider => ({
    id: "test",
    comment: impl,
  });

  it("is off by default", async () => {
    expect(await withCommentary(null, c, fallback)).toEqual({ ...fallback, source: "template" });
  });

  it("accepts a short, valid line", async () => {
    const r = await withCommentary(
      provider(async () => "  A fresh, original quip.  "),
      c,
      fallback
    );
    expect(r).toMatchObject({ text: "A fresh, original quip.", source: "provider", id: "ai:test" });
  });

  it("falls back on timeout, errors and invalid output", async () => {
    const slow = provider(() => new Promise((resolve) => setTimeout(() => resolve("late"), 200)));
    expect((await withCommentary(slow, c, fallback, 20)).source).toBe("template");
    expect(
      (
        await withCommentary(
          provider(async () => {
            throw new Error("down");
          }),
          c,
          fallback
        )
      ).source
    ).toBe("template");
    for (const bad of [
      "x".repeat(COMMENT_MAX_LENGTH + 1),
      "see https://example.com",
      "follow @someone",
      "#ad",
      "two\nlines",
      "",
      42,
    ]) {
      expect(validComment(bad), String(bad)).toBe(false);
      const r = await withCommentary(
        provider(async () => bad as string),
        c,
        fallback
      );
      expect(r.source).toBe("template");
    }
  });
});
