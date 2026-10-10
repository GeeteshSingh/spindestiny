/**
 * Deterministic SVG geometry.
 *
 * SVG rendered on the server and hydrated in the browser must serialize to identical
 * strings. Math.sin/Math.cos are "implementation-approximated" in ECMAScript, so Node
 * and a browser can disagree in the last bit (e.g. 229.66299597902037 vs
 * 229.66299597902034), which React reports as a hydration mismatch.
 *
 * This module therefore never calls Math.sin/Math.cos. It evaluates them with a fixed
 * series using only + − × ÷, which IEEE 754 requires to be correctly rounded, so every
 * engine produces the same bits. Coordinates are then rounded to COORD_DECIMALS.
 */

/** Decimal places kept in serialized coordinates (0.001 user units: far below a pixel). */
export const COORD_DECIMALS = 3;
const SCALE = 10 ** COORD_DECIMALS;

/** Taylor terms to x^27; error < 1e-15 for |x| ≤ π, far below the rounding step. */
const TERMS = 14;

function sinSeries(x: number): number {
  const x2 = x * x;
  let term = x;
  let sum = x;
  for (let n = 1; n < TERMS; n++) {
    term = (-term * x2) / (2 * n * (2 * n + 1));
    sum += term;
  }
  return sum;
}

function cosSeries(x: number): number {
  const x2 = x * x;
  let term = 1;
  let sum = 1;
  for (let n = 1; n < TERMS; n++) {
    term = (-term * x2) / ((2 * n - 1) * (2 * n));
    sum += term;
  }
  return sum;
}

/** Sine and cosine of an angle in degrees, identical on every JavaScript engine. */
export function sinCosDeg(degrees: number): { sin: number; cos: number } {
  // Reduce to [-180, 180) so the series argument stays within [-π, π]. % is exact.
  let d = ((degrees % 360) + 360) % 360;
  if (d >= 180) d -= 360;
  const x = (d * Math.PI) / 180;
  return { sin: sinSeries(x), cos: cosSeries(x) };
}

/** Rounds to COORD_DECIMALS; normalizes -0 so it serializes as "0". */
export function roundCoord(value: number): number {
  return Math.round(value * SCALE) / SCALE + 0;
}

/**
 * Point at `radius` from (cx, cy). `angle` is in degrees, clockwise from 12 o'clock.
 * The result is already rounded and safe to serialize.
 */
export function polarPoint(cx: number, cy: number, radius: number, angle: number) {
  const { sin, cos } = sinCosDeg(angle - 90);
  return { x: roundCoord(cx + radius * cos), y: roundCoord(cy + radius * sin) };
}

/** Path for an annular segment (ring slice) between two angles, in degrees. */
export function ringSegmentPath(
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  start: number,
  end: number
): string {
  const a = polarPoint(cx, cy, outer, start);
  const b = polarPoint(cx, cy, outer, end);
  const c = polarPoint(cx, cy, inner, end);
  const d = polarPoint(cx, cy, inner, start);
  const large = end - start > 180 ? 1 : 0;
  return `M${a.x} ${a.y} A${outer} ${outer} 0 ${large} 1 ${b.x} ${b.y} L${c.x} ${c.y} A${inner} ${inner} 0 ${large} 0 ${d.x} ${d.y} Z`;
}
