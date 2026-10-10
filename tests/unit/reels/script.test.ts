// @vitest-environment node
import { describe, expect, it } from "vitest";
import { REEL_TEMPLATE } from "@/config/reel-template";
import { rulesForVersion } from "@/lib/generation/rules";
import { rulesV2 } from "@/lib/generation/rules-v2";
import { replayEvents } from "@/lib/reels/events";
import { selectReelReactions } from "@/lib/reels/reactions";
import { buildReelScript, reelTimeline, sceneAt } from "@/lib/reels/script";
import { PLATFORM_LIMITS } from "@/lib/reels/service";
import { sfxCues } from "@/lib/reels/sfx";
import { characterRow, eventRows, findCharacter } from "../../helpers/reel-fixtures";

function scriptFor(seed: number, pace: "standard" | "quick" = "standard", overrides = {}) {
  const c = characterRow(rulesV2, seed, overrides);
  const replay = replayEvents(eventRows(c), rulesForVersion);
  if (!replay.ok) throw new Error(replay.reason);
  return {
    c,
    script: buildReelScript(rulesV2, replay.character, selectReelReactions(replay.character, []), {
      pace,
      site: "spindestiny.example",
    }),
  };
}

describe("render script (Phase 12)", () => {
  it("uses exactly the stored character's facts", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { c, script } = scriptFor(seed);
      expect(script.characterId).toBe(c.id);
      expect(script.name).toBe(c.name);
      expect(script.score).toBe(c.score);
      expect(script.rarity).toBe(c.rarity.toLowerCase());
      expect(script.alignment).toBe(c.alignment.toLowerCase());
      for (const s of script.stats) expect(s.value).toBe(c[s.id as "strength"]);
      const reveal = (w: string) => script.reveals.find((r) => r.wheel === w)!;
      expect(reveal("strength").display).toBe(String(c.strength));
      expect(reveal("alignment").display.toLowerCase()).toBe(c.alignment.toLowerCase());
    }
  });

  it("keeps the recorded reveal order and lands every strip on the recorded result", () => {
    const { script } = scriptFor(7);
    expect(script.reveals.map((r) => r.wheel)).toEqual([
      "strength",
      "speed",
      "intelligence",
      "durability",
      "stamina",
      "luck",
      "power",
      "ability",
      "weapon",
      "companion",
      "alignment",
    ]);
    for (const r of script.reveals) {
      expect(r.strip).toHaveLength(REEL_TEMPLATE.stripItems);
      expect(r.strip.at(-1)).toBe(r.display);
      expect(r.reaction.length).toBeGreaterThan(0);
    }
  });

  it("includes the Antihero choice only for Antiheroes", () => {
    const a = findCharacter(rulesV2, (x) => x.alignment === "ANTIHERO", {
      antiheroPath: "DESTROY",
    });
    const replay = replayEvents(eventRows(a), rulesForVersion);
    if (!replay.ok) throw new Error(replay.reason);
    const script = buildReelScript(
      rulesV2,
      replay.character,
      selectReelReactions(replay.character, []),
      { site: "" }
    );
    expect(script.path?.title).toBe("Destroy Mankind");
    expect(scriptFor(findSeed("HERO")).script.path).toBeNull();
  });

  it("is plain JSON (it is frozen into the database)", () => {
    const { script } = scriptFor(3);
    expect(JSON.parse(JSON.stringify(script))).toEqual(script);
  });
});

function findSeed(alignment: string) {
  for (let s = 1; ; s++) if (characterRow(rulesV2, s).alignment === alignment) return s;
}

describe("timeline", () => {
  it.each(["standard", "quick"] as const)("%s pace fits the platform limits", (pace) => {
    for (const alignment of ["HERO", "ANTIHERO"]) {
      const { script } = scriptFor(findSeed(alignment), pace);
      const t = reelTimeline(script);
      const ms = (t.durationInFrames / t.fps) * 1000;
      expect(ms).toBeGreaterThanOrEqual(PLATFORM_LIMITS.minDurationMs);
      expect(ms).toBeLessThanOrEqual(60_000); // well under the 15-minute limit
      // Scenes are contiguous and cover the whole video.
      let at = 0;
      for (const s of t.scenes) {
        expect(s.from).toBe(at);
        at += s.duration;
      }
      expect(at).toBe(t.durationInFrames);
      expect(t.scenes.filter((s) => s.kind === "path")).toHaveLength(
        alignment === "ANTIHERO" ? 1 : 0
      );
    }
  });

  it("standard pace is about 42 seconds", () => {
    const t = reelTimeline(scriptFor(findSeed("HERO")).script);
    expect(t.durationInFrames / t.fps).toBeCloseTo(41.8, 0);
  });

  it("sceneAt finds the scene for every frame", () => {
    const t = reelTimeline(scriptFor(2).script);
    expect(sceneAt(t, 0).kind).toBe("hook");
    expect(sceneAt(t, t.durationInFrames - 1).kind).toBe("closing");
    expect(sceneAt(t, t.durationInFrames + 50).kind).toBe("closing");
  });

  it("sound cues fall inside the video, one landing per wheel", () => {
    const t = reelTimeline(scriptFor(findSeed("ANTIHERO")).script);
    const cues = sfxCues(t);
    for (const cue of cues) {
      expect(cue.frame).toBeGreaterThanOrEqual(0);
      expect(cue.frame).toBeLessThan(t.durationInFrames);
    }
    const reveals = t.scenes.filter((s) => s.kind === "reveal");
    for (const r of reveals) {
      if (r.kind !== "reveal") continue;
      expect(cues.some((c) => c.frame === r.from + r.spin && c.sound !== "tick")).toBe(true);
    }
    expect(cues.filter((c) => c.sound === "impact")).toHaveLength(2); // alignment + Antihero choice
  });
});
