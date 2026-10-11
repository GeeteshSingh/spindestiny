import type { QrCode } from "@/lib/server/upi-qr";

/** Renders a QR code with the white quiet zone scanners need, even on the dark theme. */
export function UpiQr({ qr, label }: { qr: QrCode; label: string }) {
  const margin = 4;
  const view = qr.size + margin * 2;
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`${-margin} ${-margin} ${view} ${view}`}
      className="size-48 rounded-control"
      shapeRendering="crispEdges"
      data-testid="upi-qr"
    >
      <rect x={-margin} y={-margin} width={view} height={view} fill="#ffffff" />
      <path d={qr.path} fill="#000000" />
    </svg>
  );
}
