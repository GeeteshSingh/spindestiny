import { afterEach, describe, expect, it, vi } from "vitest";
import {
  COORD_DECIMALS,
  polarPoint,
  ringSegmentPath,
  roundCoord,
  sinCosDeg,
} from "@/lib/svg-geometry";

const STEP = 360 / 11;
const NUMBER = /-?\d+(?:\.\d+)?/g;

function decimals(n: string): number {
  return n.includes(".") ? n.split(".")[1]!.length : 0;
}

/** Simulates another engine whose Math.sin/Math.cos differ in the last bit. */
function perturbTrig() {
  const sin = Math.sin;
  const cos = Math.cos;
  vi.spyOn(Math, "sin").mockImplementation((x) => sin(x) * (1 + Number.EPSILON));
  vi.spyOn(Math, "cos").mockImplementation((x) => cos(x) * (1 - Number.EPSILON));
}

afterEach(() => vi.restoreAllMocks());

describe("sinCosDeg", () => {
  it("matches Math.sin/Math.cos far below the rounding step", () => {
    for (let deg = -720; deg <= 720; deg += 0.37) {
      const { sin, cos } = sinCosDeg(deg);
      const rad = (deg * Math.PI) / 180;
      expect(Math.abs(sin - Math.sin(rad))).toBeLessThan(1e-12);
      expect(Math.abs(cos - Math.cos(rad))).toBeLessThan(1e-12);
    }
  });

  it("never calls Math.sin or Math.cos", () => {
    const sin = vi.spyOn(Math, "sin");
    const cos = vi.spyOn(Math, "cos");
    for (let i = 0; i <= 11; i++) sinCosDeg(i * STEP - 90);
    expect(sin).not.toHaveBeenCalled();
    expect(cos).not.toHaveBeenCalled();
  });

  it("treats equivalent angles identically after rounding", () => {
    for (const [a, b] of [
      [0, 360],
      [-90, 270],
      [45, 405],
      [180, -180],
      [STEP, STEP + 720],
    ]) {
      expect(polarPoint(200, 200, 190, a)).toEqual(polarPoint(200, 200, 190, b));
    }
  });
});

describe("roundCoord", () => {
  it("keeps at most COORD_DECIMALS decimals", () => {
    for (let v = -400; v <= 400; v += 0.1234567) {
      expect(decimals(String(roundCoord(v)))).toBeLessThanOrEqual(COORD_DECIMALS);
    }
  });

  it("is idempotent and normalizes negative zero", () => {
    for (const v of [229.66299597902034, 229.66299597902037, 41.6116282163989, 0.0005, -0.0004]) {
      expect(roundCoord(roundCoord(v))).toBe(roundCoord(v));
    }
    expect(Object.is(roundCoord(-0.0001), 0)).toBe(true);
    expect(String(roundCoord(-0))).toBe("0");
  });

  it("collapses the server/client values from the reported mismatch", () => {
    expect(roundCoord(229.66299597902037)).toBe(roundCoord(229.66299597902034));
    expect(roundCoord(41.6116282163989)).toBe(roundCoord(41.61162821639889));
  });
});

describe("polarPoint", () => {
  it("lands exactly on the cardinal points", () => {
    expect(polarPoint(200, 200, 190, 0)).toEqual({ x: 200, y: 10 });
    expect(polarPoint(200, 200, 190, 90)).toEqual({ x: 390, y: 200 });
    expect(polarPoint(200, 200, 190, 180)).toEqual({ x: 200, y: 390 });
    expect(polarPoint(200, 200, 190, 270)).toEqual({ x: 10, y: 200 });
  });

  it("is unaffected by last-bit differences in the engine's trig functions", () => {
    const before = Array.from({ length: 12 }, (_, i) => polarPoint(200, 200, 141, i * STEP));
    perturbTrig();
    const after = Array.from({ length: 12 }, (_, i) => polarPoint(200, 200, 141, i * STEP));
    expect(after).toEqual(before);
  });
});

describe("ringSegmentPath", () => {
  const segments = () =>
    Array.from({ length: 11 }, (_, i) =>
      ringSegmentPath(200, 200, 190, 92, i * STEP + 0.8, (i + 1) * STEP - 0.8)
    );

  it("serializes the wheel's segments to stable strings", () => {
    const paths = segments();
    expect(paths[0]).toBe(
      "M202.653 10.019 A190 190 0 0 1 300.48 38.743 L248.653 121.918 A92 92 0 0 0 201.285 108.009 Z"
    );
    // Last segment: closes the circle at the 360° boundary, mirroring the first.
    expect(paths[10]).toBe(
      "M99.52 38.743 A190 190 0 0 1 197.347 10.019 L198.715 108.009 A92 92 0 0 0 151.347 121.918 Z"
    );
    expect(segments()).toEqual(paths);
  });

  it("uses fixed precision for every coordinate", () => {
    for (const path of segments()) {
      for (const n of path.match(NUMBER) ?? []) {
        expect(decimals(n)).toBeLessThanOrEqual(COORD_DECIMALS);
      }
    }
  });

  it("sets the large-arc flag only above 180°", () => {
    expect(ringSegmentPath(200, 200, 190, 92, 0, 180)).toContain(" 0 0 1 ");
    expect(ringSegmentPath(200, 200, 190, 92, 0, 180.5)).toContain(" 0 1 1 ");
  });
});
