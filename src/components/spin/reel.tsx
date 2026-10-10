"use client";

import { useEffect, useRef, type CSSProperties } from "react";

export const REEL_DURATION_MS = 1200;
const ITEM_REM = 2.5;

/**
 * Rolls through `items` and stops on the last one (the server's result). Only mounted
 * after the server has answered, and never when reduced motion is requested.
 * `onDone` fires exactly once: on animationend/cancel, or from a bounded fallback timer
 * so the wheel can't stay stuck if the animation never runs.
 */
export function Reel({ items, onDone }: { items: string[]; onDone: () => void }) {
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
    const fallback = setTimeout(finish, REEL_DURATION_MS + 500);
    return () => {
      clearTimeout(fallback);
      element?.removeEventListener("animationend", finish);
      element?.removeEventListener("animationcancel", finish);
    };
  }, []);

  const style = { "--reel-offset": `-${(items.length - 1) * ITEM_REM}rem` } as CSSProperties;
  return (
    <div aria-hidden className="h-10 overflow-hidden" data-testid="reel">
      <ul ref={strip} className="animate-reel" style={style}>
        {items.map((item, i) => (
          <li key={i} className="flex h-10 items-center text-2xl font-bold text-ink tabular-nums">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
