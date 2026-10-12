"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { DestinyWheel } from "@/components/ui/destiny-wheel";
import { cn } from "@/lib/cn";
import { SPIN_EASING_CSS, tickTimes } from "@/lib/client/audio";
import type { Reaction } from "@/lib/client/reactions";
import { reelItems, resultLabel } from "@/lib/client/reel";
import type { WheelId } from "@/lib/client/spin-api";
import type { WheelUi } from "@/lib/client/spin-state";
import { Reel } from "./reel";
import type { WheelPresentation } from "./wheel-card";

/**
 * Reel length and duration per spin. Every spin eases in and slows to a long finish
 * (SPIN_EASING); the final (alignment) spin is longer and has more frames.
 */
export function spinShape(wheel: WheelId) {
  return wheel === "alignment"
    ? { frames: 30, durationMs: 5000 }
    : { frames: 22, durationMs: 2600 };
}

export const spinTicks = (wheel: WheelId) => {
  const { frames, durationMs } = spinShape(wheel);
  return tickTimes(frames, durationMs);
};

/**
 * The roulette: the wheel currently spinning (or the result on display), its reel
 * decelerating onto the server's stored value, the result and its reaction.
 * Decorative parts are aria-hidden; results are announced by the page's live region.
 *
 * The final reel holds on its last frame for `finalBeatMs` before the reveal. The hold
 * timer is cleared on unmount and whenever the stage moves on (e.g. Skip), so no stale
 * callback survives; a late callback would be ignored by the reducer anyway.
 */
export function RouletteStage({
  wheel,
  state,
  reaction,
  onAnimationDone,
  idleText,
  finalBeatMs,
}: {
  wheel: WheelPresentation | null;
  state: WheelUi | null;
  reaction: Reaction | null;
  onAnimationDone: () => void;
  idleText: string;
  finalBeatMs: number;
}) {
  const spinning = state?.status === "spinning" && state.result !== null;
  const waiting = state?.status === "pending";
  const revealed = state?.status === "revealed" && state.result !== null;
  const id = (wheel?.id ?? "strength") as WheelId;
  const final = id === "alignment";
  const shape = spinShape(id);

  const beat = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (beat.current) clearTimeout(beat.current);
      beat.current = null;
    };
  }, [id, spinning]);

  function onReelDone() {
    if (!final || finalBeatMs <= 0) return onAnimationDone();
    if (beat.current) return; // already holding
    beat.current = setTimeout(() => {
      beat.current = null;
      onAnimationDone();
    }, finalBeatMs);
  }

  const motion = {
    "--roulette-duration": `${shape.durationMs}ms`,
    "--spin-easing": SPIN_EASING_CSS,
  } as CSSProperties;

  return (
    <div
      className={cn(
        "flex flex-col items-center gap-4 rounded-card border bg-night-deep p-6 text-center sm:p-10",
        final && (spinning || waiting) ? "border-line-strong" : "border-line"
      )}
      style={motion}
      data-testid="roulette-stage"
    >
      <DestinyWheel
        drift={false}
        className="w-52 sm:w-64"
        wheelClassName={cn((spinning || waiting) && "motion-safe:animate-roulette")}
      />
      <p className="text-sm font-bold tracking-wide text-ink-muted">
        {wheel ? (final ? "Final spin: alignment" : wheel.label) : " "}
      </p>
      <div className="flex min-h-16 w-full items-center justify-center">
        {spinning && state?.result ? (
          <Reel
            key={`${id}-reel`}
            size="lg"
            items={reelItems(state.result, wheel?.options ?? [], shape.frames)}
            durationMs={shape.durationMs}
            onDone={onReelDone}
          />
        ) : waiting ? (
          <p className="font-display text-4xl font-bold text-ink-faint">…</p>
        ) : revealed && state?.result ? (
          <p
            key={`${id}-result`}
            className={cn(
              "font-display text-5xl font-bold text-ink [overflow-wrap:anywhere]",
              final ? "motion-safe:animate-reveal-final" : "motion-safe:animate-reveal-pop"
            )}
            data-testid="stage-result"
          >
            {resultLabel(state.result)}
          </p>
        ) : (
          <p className="max-w-[40ch] text-ink-muted">{idleText}</p>
        )}
      </div>
      <p className="min-h-12 max-w-[48ch] text-lg text-ink" data-testid="stage-reaction">
        {revealed && reaction ? reaction.text : ""}
      </p>
    </div>
  );
}
