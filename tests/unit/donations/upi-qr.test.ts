// @vitest-environment node
import jsQR from "jsqr";
import { create } from "qrcode";
import { describe, expect, it } from "vitest";
import { loadBusiness, upiLink } from "@/lib/server/business";
import { qrCode } from "@/lib/server/upi-qr";

/** Rasterises the SVG path the site renders (quiet zone 4, 8 px per module) and decodes it. */
function decodeRenderedQr(text: string): string | null {
  const { size, path } = qrCode(text);
  const margin = 4;
  const scale = 8;
  const px = (size + margin * 2) * scale;
  const data = new Uint8ClampedArray(px * px * 4).fill(255);
  for (const m of path.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
    const x0 = (Number(m[1]) + margin) * scale;
    const y0 = (Number(m[2]) + margin) * scale;
    for (let y = y0; y < y0 + scale; y++)
      for (let x = x0; x < x0 + scale; x++) {
        const i = (y * px + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = 0;
      }
  }
  return jsQR(data, px, px)?.data ?? null;
}

describe("UPI QR code", () => {
  const donation = loadBusiness({}).donation!;
  const link = upiLink(donation);

  it("decodes to exactly the UPI payment intent for geetesh@axis, in INR, with no amount", () => {
    expect(link).toBe("upi://pay?pa=geetesh@axis&cu=INR");
    const decoded = decodeRenderedQr(link);
    expect(decoded).toBe(link);
    const params = new URLSearchParams(decoded!.split("?")[1]);
    expect(params.get("pa")).toBe("geetesh@axis");
    expect(params.get("cu")).toBe("INR");
    for (const absent of ["am", "pn", "tn", "mc", "tr"])
      expect(params.has(absent), absent).toBe(false);
  });

  it("the rendered path covers exactly the encoder's dark modules", () => {
    const { size, path } = qrCode(link);
    const modules = create(link, { errorCorrectionLevel: "M" }).modules;
    const dark = Array.from({ length: size * size }, (_, i) => modules.data[i]).filter(
      Boolean
    ).length;
    expect(path.match(/M\d+ \d+h1v1h-1z/g)!.length).toBe(dark);
    expect(qrCode(link)).toEqual(qrCode(link)); // deterministic
  });

  it("encodes an override UPI ID too", () => {
    const other = upiLink({ upiId: "operator.name@okbank", recipient: null });
    expect(decodeRenderedQr(other)).toBe("upi://pay?pa=operator.name@okbank&cu=INR");
  });
});
