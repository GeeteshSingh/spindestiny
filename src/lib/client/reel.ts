import type { WheelResult } from "./spin-api";

/** The text shown for a revealed result. */
export function resultLabel(result: WheelResult): string {
  if (result.kind === "alignment") return result.alignment === "hero" ? "Hero" : "Villain";
  if (result.kind === "stat") return String(result.value);
  return result.label;
}

const FRAMES = 8;

/**
 * Frames for the reveal animation, built only after the server has returned the result.
 * The sequence is a deterministic function of that result (no randomness) and always
 * ends on it, so the animation can't show or imply any other outcome as final.
 */
export function reelItems(result: WheelResult, traitOptions: readonly string[]): string[] {
  const final = resultLabel(result);
  let decoys: string[];
  if (result.kind === "alignment") {
    decoys = Array.from({ length: FRAMES - 1 }, (_, i) =>
      (i + (result.alignment === "hero" ? 0 : 1)) % 2 === 0 ? "Villain" : "Hero"
    );
  } else if (result.kind === "stat") {
    decoys = Array.from({ length: FRAMES - 1 }, (_, i) =>
      String(((result.value + 37 * (i + 1)) % 100) + 1)
    );
  } else {
    const options = traitOptions.length > 0 ? traitOptions : [final];
    const index = Math.max(0, options.indexOf(final));
    decoys = Array.from(
      { length: FRAMES - 1 },
      (_, i) => options[(index + i + 1) % options.length]!
    );
  }
  return [...decoys, final];
}
