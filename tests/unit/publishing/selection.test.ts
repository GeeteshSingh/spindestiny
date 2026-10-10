// @vitest-environment node
import { describe, expect, it } from "vitest";
import { canTransition, TRANSITIONS } from "@/lib/publishing/state";
import { buildCaption, scoreScript, similaritySignature } from "@/lib/publishing/selection";
import { rulesForVersion } from "@/lib/generation/rules";
import { rulesV2 } from "@/lib/generation/rules-v2";
import { replayEvents } from "@/lib/reels/events";
import { selectReelReactions } from "@/lib/reels/reactions";
import { buildReelScript, type ReelScript } from "@/lib/reels/script";
import { characterRow, eventRows } from "../../helpers/reel-fixtures";

function script(seed: number): ReelScript {
  const replay = replayEvents(eventRows(characterRow(rulesV2, seed)), rulesForVersion);
  if (!replay.ok) throw new Error(replay.reason);
  return buildReelScript(rulesV2, replay.character, selectReelReactions(replay.character, []), {
    site: "spindestiny.example",
  });
}

describe("selection score (Phase 13)", () => {
  const base = script(1);
  it("rewards rarity, unusual combinations, special pets and powers, and explains every point", () => {
    const common = scoreScript({
      ...base,
      rarity: "common",
      reactionIds: ["hook:0", "verdict:0"],
      traits: base.traits.map((t) => ({ ...t, tier: "common" as const })),
      alignment: "hero",
      stats: base.stats.map((s) => ({ ...s, value: 50 })),
    });
    expect(common).toEqual({ score: 0, reasons: [] });
    const wild = scoreScript(
      {
        ...base,
        rarity: "legendary",
        alignment: "antihero",
        reactionIds: ["hook:0", "glass-cannon:0", "pet-carry:0"],
        traits: base.traits.map((t) => ({
          ...t,
          tier: t.id === "companion" || t.id === "power" ? ("legendary" as const) : t.tier,
        })),
        stats: base.stats.map((s, i) => ({ ...s, value: i === 0 ? 99 : 50 })),
      },
      { durationMs: 42_000 }
    );
    expect(wild.score).toBe(95); // 30 + 24 + 10 + 8 + 8 + 5 + 5 + 5: every positive weight
    expect(wild.reasons.join(" ")).toMatch(
      /legendary rarity.*unusual combination.*legendary companion.*legendary power.*specific verdict.*antihero.*extreme stat.*good length/
    );
  });

  it("is deterministic and between 0 and 100 for real characters", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const s = script(seed);
      const a = scoreScript(s, { durationMs: 41_800 });
      expect(a).toEqual(scoreScript(s, { durationMs: 41_800 }));
      expect(a.score).toBeGreaterThanOrEqual(0);
      expect(a.score).toBeLessThanOrEqual(100);
    }
  });

  it("similar reels share a signature", () => {
    expect(similaritySignature(base)).toBe(similaritySignature({ ...base }));
    expect(
      similaritySignature({ ...base, rarity: base.rarity === "legendary" ? "common" : "legendary" })
    ).not.toBe(similaritySignature(base));
  });
});

describe("caption", () => {
  it("states only recorded facts, the site and a verdict, within Instagram's limit", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = script(seed);
      const caption = buildCaption(s);
      expect(caption).toContain(s.name);
      expect(caption).toContain(`Score ${s.score}`);
      expect(caption).toContain("spindestiny.example");
      expect(caption).toContain("Fictional character");
      expect(caption.length).toBeLessThanOrEqual(2200);
      expect((caption.match(/#/g) ?? []).length).toBeLessThanOrEqual(5);
      expect(caption).not.toMatch(/@|session|cookie|token/i);
    }
  });
});

describe("publication state machine", () => {
  it("follows GENERATED → … → PUBLISHED with failure, cancellation and retry states", () => {
    const path = [
      "PENDING_REVIEW",
      "APPROVED",
      "UPLOAD_PENDING",
      "PROCESSING",
      "PUBLISHED",
    ] as const;
    for (let i = 0; i < path.length - 1; i++)
      expect(canTransition(path[i]!, path[i + 1]!)).toBe(true);
    expect(TRANSITIONS.PUBLISHED).toEqual([]);
    expect(TRANSITIONS.REJECTED).toEqual([]);
    expect(canTransition("PENDING_REVIEW", "PUBLISHED")).toBe(false);
    expect(canTransition("APPROVED", "PUBLISHED")).toBe(false);
    expect(canTransition("PROCESSING", "UPLOAD_PENDING")).toBe(true); // new container
    expect(canTransition("FAILED", "APPROVED")).toBe(true); // admin retry
    expect(canTransition("CANCELLED", "APPROVED")).toBe(false);
  });
});
