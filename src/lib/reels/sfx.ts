import { REEL_TEMPLATE } from "@/config/reel-template";
import { tickTimes } from "@/lib/client/audio";
import type { Timeline } from "./script";

/**
 * When each sound plays (Phase 12). Ticks follow the slot strip as it passes each item
 * (same easing as the site), a click when a wheel lands, a deeper impact for the
 * alignment and the Antihero choice. Pure, so it's tested without rendering.
 */

export type SfxCue = {
  frame: number;
  frames: number;
  sound: "tick" | "land" | "impact";
  gain: number;
};

export function sfxCues(timeline: Timeline): SfxCue[] {
  const fps = timeline.fps;
  const cues: SfxCue[] = [];
  const reveals = timeline.scenes.filter((s) => s.kind === "reveal");
  for (const scene of timeline.scenes) {
    if (scene.kind === "reveal") {
      const last = scene === reveals.at(-1);
      const times = tickTimes(REEL_TEMPLATE.stripItems, (scene.spin / fps) * 1000);
      for (const ms of times.slice(0, -1))
        cues.push({
          frame: scene.from + Math.round((ms / 1000) * fps),
          frames: 3,
          sound: "tick",
          gain: 0.5,
        });
      cues.push({
        frame: scene.from + scene.spin,
        frames: last ? 45 : 15,
        sound: last ? "impact" : "land",
        gain: 1,
      });
    } else if (scene.kind === "path") {
      cues.push({ frame: scene.from + 6, frames: 45, sound: "impact", gain: 1 });
    } else if (scene.kind === "card") {
      cues.push({ frame: scene.from, frames: 15, sound: "land", gain: 0.8 });
    }
  }
  return cues;
}
