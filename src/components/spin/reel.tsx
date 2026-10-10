"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { SPIN_EASING_CSS } from "@/lib/client/audio";

export const REEL_DURATION_MS = 1200;
const ITEM_REM = 2.5;

/**
 * Rolls through `items` and stops on the last one (the server's result). Only mounted
 * after the server has answered, and never when reduced motion is requested.
 * `onDone` fires exactly once: on animationend/cancel, or from a bounded fallback timer
 * so the wheel can't stay stuck if the animation never runs.
 */
export function Reel({
  items,
  onDone,
  durationMs = REEL_DURATION_MS,
  size = "md",
}: {
  items: string[];
  onDone: () => void;
  /** Decelerates over this long (ease-out-cubic, see audio.tickTimes). */
  durationMs?: number;
  size?: "md" | "lg";
}) {
  const strip = useRef<HTMLUListElement>(null);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      onDoneRef.current();
    };
    const element = strip.current;
    element?.addEventListener("animationend", finish);
    element?.addEventListener("animationcancel", finish);
    const fallback = setTimeout(finish, durationMs + 500);
    return () => {
      clearTimeout(fallback);
      element?.removeEventListener("animationend", finish);
      element?.removeEventListener("animationcancel", finish);
    };
    // Runs once per mount; a new spin mounts a new reel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const item = size === "lg" ? 4 : ITEM_REM;
  const style = {
    "--reel-offset": `-${(items.length - 1) * item}rem`,
    "--reel-duration": `${durationMs}ms`,
    "--spin-easing": SPIN_EASING_CSS,
  } as CSSProperties;
  return (
    <div
      aria-hidden
      className={size === "lg" ? "h-16 overflow-hidden" : "h-10 overflow-hidden"}
      data-testid="reel"
    >
      <ul ref={strip} className="animate-reel" style={style}>
        {items.map((label, i) => (
          <li
            key={i}
            className={
              size === "lg"
                ? "flex h-16 items-center justify-center font-display text-5xl font-bold text-ink tabular-nums [overflow-wrap:anywhere]"
                : "flex h-10 items-center text-2xl font-bold text-ink tabular-nums"
            }
          >
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}
