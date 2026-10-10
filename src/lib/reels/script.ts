import { ANTIHERO_NARRATIVES, PATH_REACTIONS } from "@/config/reactions";
import { REEL_CLOSING } from "@/config/reel-reactions";
import { REEL_TEMPLATE, type ReelPace, type ReelTiming } from "@/config/reel-template";
import { wheels as wheelLabels } from "@/config/wheels";
import { reactionsFor } from "@/lib/client/reactions";
import { reelItems, resultLabel } from "@/lib/client/reel";
import type { AlignmentId, GameRules, RarityId, TierId } from "@/lib/generation/rules-schema";
import type { ReplayedCharacter } from "./events";
import type { ChosenReaction, ReelReactions } from "./reactions";

/**
 * The render script (Phase 12, ADR-031): everything the video shows, built from the
 * replayed event log and frozen into the render job. The composition reads only this,
 * so a video can't show anything the server didn't record.
 */

export const SCRIPT_SCHEMA = 1;

export type ScriptReveal = {
  wheel: string;
  wheelLabel: string;
  kind: "stat" | "trait" | "alignment";
  /** The recorded result as displayed. */
  display: string;
  /** Trait tier, stat band or alignment id (for colour and the chip). */
  detail: string;
  /** Slot strip; the last item is always `display`. */
  strip: string[];
  reaction: string;
};

export type ReelScript = {
  schema: typeof SCRIPT_SCHEMA;
  templateVersion: number;
  pace: ReelPace;
  characterId: string;
  rulesVersion: number;
  name: string;
  alignment: AlignmentId;
  antiheroPath: "save" | "destroy" | null;
  score: number;
  rarity: RarityId;
  statTotal: number;
  traitBonus: number;
  stats: { id: string; label: string; value: number }[];
  traits: { id: string; label: string; value: string; tier: TierId }[];
  reveals: ScriptReveal[];
  hook: string;
  path: { title: string; reaction: string } | null;
  verdict: string[];
  closing: { text: string; site: string };
  reactionIds: string[];
};

const labels = new Map(wheelLabels.map((w) => [w.id, w.label]));
const ALIGNMENT_LABELS = { hero: "Hero", villain: "Villain", antihero: "Antihero" } as const;

export function buildReelScript(
  rules: GameRules,
  character: ReplayedCharacter,
  reactions: { hook: ChosenReaction; verdict: ChosenReaction[] } | ReelReactions,
  options: { pace?: ReelPace; site: string; templateVersion?: number }
): ReelScript {
  // Per-reveal captions come from the live roulette catalogue, in recorded order.
  const captions = reactionsFor(character.reveals);
  const reveals = character.reveals.map((reveal): ScriptReveal => {
    const options =
      reveal.kind === "trait"
        ? (rules.traitWheels.find((w) => w.id === reveal.wheel)?.options.map((o) => o.label) ?? [])
        : reveal.kind === "alignment"
          ? rules.alignments.map((a) => ALIGNMENT_LABELS[a.id])
          : [];
    return {
      wheel: reveal.wheel,
      wheelLabel:
        reveal.kind === "alignment"
          ? "Alignment"
          : (labels.get(reveal.wheel) ??
            rules.traitWheels.find((w) => w.id === reveal.wheel)?.label ??
            reveal.wheel),
      kind: reveal.kind,
      display: resultLabel(reveal),
      detail:
        reveal.kind === "stat"
          ? reveal.band
          : reveal.kind === "trait"
            ? reveal.tier
            : reveal.alignment,
      strip: reelItems(reveal, options, REEL_TEMPLATE.stripItems),
      reaction: captions.get(reveal.wheel)?.text ?? "The wheel has spoken.",
    };
  });

  const path = character.antiheroPath
    ? {
        title: ANTIHERO_NARRATIVES[character.antiheroPath].title,
        reaction: PATH_REACTIONS[character.antiheroPath],
      }
    : null;

  return {
    schema: SCRIPT_SCHEMA,
    templateVersion: options.templateVersion ?? REEL_TEMPLATE.version,
    pace: options.pace ?? "standard",
    characterId: character.characterId,
    rulesVersion: character.rulesVersion,
    name: character.name,
    alignment: character.alignment,
    antiheroPath: character.antiheroPath,
    score: character.score,
    rarity: character.rarity,
    statTotal: character.statTotal,
    traitBonus: character.traitBonus,
    stats: rules.stats.map((id) => ({
      id,
      label: labels.get(id) ?? id,
      value: character.stats[id],
    })),
    traits: rules.traitWheels.map((w) => ({
      id: w.id,
      label: labels.get(w.id) ?? w.label,
      value: character.traits[w.id].label,
      tier: character.traits[w.id].tier,
    })),
    reveals,
    hook: reactions.hook.text,
    path,
    verdict: reactions.verdict.map((v) => v.text),
    closing: { text: REEL_CLOSING, site: options.site },
    reactionIds: [reactions.hook.id, ...reactions.verdict.map((v) => v.id)],
  };
}

// --- Timeline ----------------------------------------------------------------

export type Scene =
  | { kind: "hook"; from: number; duration: number }
  | { kind: "reveal"; index: number; from: number; duration: number; spin: number }
  | { kind: "path"; from: number; duration: number }
  | { kind: "card"; from: number; duration: number }
  | { kind: "verdict"; from: number; duration: number }
  | { kind: "closing"; from: number; duration: number };

export type Timeline = { scenes: Scene[]; durationInFrames: number; fps: number };

export function reelTimeline(
  script: Pick<ReelScript, "reveals" | "path" | "pace">,
  timing: ReelTiming = REEL_TEMPLATE.paces[script.pace]
): Timeline {
  const scenes: Scene[] = [];
  let at = 0;
  const push = <S extends Scene>(scene: S) => {
    scenes.push(scene);
    at += scene.duration;
  };
  push({ kind: "hook", from: at, duration: timing.hook });
  script.reveals.forEach((reveal, index) => {
    const alignment = reveal.kind === "alignment";
    const spin = alignment ? timing.alignmentSpin : timing.spin;
    const hold = alignment ? timing.alignmentHold : timing.hold;
    push({ kind: "reveal", index, from: at, duration: spin + hold, spin });
  });
  if (script.path) push({ kind: "path", from: at, duration: timing.path });
  push({ kind: "card", from: at, duration: timing.card });
  push({ kind: "verdict", from: at, duration: timing.verdict });
  push({ kind: "closing", from: at, duration: timing.closing });
  return { scenes, durationInFrames: at, fps: REEL_TEMPLATE.fps };
}

/** The scene playing at `frame` (clamped to the last one). */
export function sceneAt(timeline: Timeline, frame: number): Scene {
  return (
    timeline.scenes.find((s) => frame >= s.from && frame < s.from + s.duration) ??
    timeline.scenes.at(-1)!
  );
}
