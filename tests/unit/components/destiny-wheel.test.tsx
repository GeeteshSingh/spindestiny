import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DestinyWheel } from "@/components/ui/destiny-wheel";
import { COORD_DECIMALS } from "@/lib/svg-geometry";

const render = () => renderToString(<DestinyWheel drift={false} />);

afterEach(() => vi.restoreAllMocks());

describe("DestinyWheel SVG", () => {
  it("serializes identically across repeated renders", () => {
    const first = render();
    for (let i = 0; i < 5; i++) expect(render()).toBe(first);
  });

  it("renders the same markup when the engine's trig differs in the last bit", () => {
    // The hydration mismatch: Node and the browser disagreed on Math.sin/Math.cos.
    const server = render();
    const sin = Math.sin;
    const cos = Math.cos;
    vi.spyOn(Math, "sin").mockImplementation((x) => sin(x) * (1 + Number.EPSILON));
    vi.spyOn(Math, "cos").mockImplementation((x) => cos(x) * (1 - Number.EPSILON));
    expect(render()).toBe(server);
  });

  it("keeps generated coordinates at fixed precision", () => {
    const html = render();
    const attrs = [...html.matchAll(/\s(?:d|x|y)="([^"]*)"/g)].map((m) => m[1]!);
    expect(attrs.length).toBeGreaterThan(11 * 2);
    for (const value of attrs) {
      for (const n of value.match(/-?\d+(?:\.\d+)?/g) ?? []) {
        const places = n.includes(".") ? n.split(".")[1]!.length : 0;
        expect(places).toBeLessThanOrEqual(COORD_DECIMALS);
      }
    }
    expect(html).not.toContain("229.66299597902");
  });

  it("keeps one segment per wheel", () => {
    expect(render().match(/d="M[^"]* A178 178 [^"]*"/g)).toHaveLength(11);
  });
});
