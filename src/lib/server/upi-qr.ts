import { create } from "qrcode";

/**
 * A QR code for a UPI payment intent, as one SVG path (no markup injection, no image
 * service). Error correction "M" balances density and robustness for phone cameras.
 */
export type QrCode = { size: number; path: string };

export function qrCode(text: string): QrCode {
  const { modules } = create(text, { errorCorrectionLevel: "M" });
  const size = modules.size;
  let path = "";
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) if (modules.get(y, x)) path += `M${x} ${y}h1v1h-1z`;
  return { size, path };
}
