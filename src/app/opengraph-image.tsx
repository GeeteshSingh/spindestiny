import { ImageResponse } from "next/og";
import { siteConfig } from "@/config/site";
import { shareImageChips } from "@/lib/share/og";

export const alt =
  "SpinDestiny: eleven spins decide whether you become a hero, a villain or an antihero";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Default social preview for every page without its own (character pages have theirs). */
export default function Image() {
  const chips = shareImageChips();
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0 90px",
        background: "#0a0e1f",
        color: "#e8eaf6",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", fontSize: 40, color: "#a9b0d3" }}>{siteConfig.name}</div>
      <div
        style={{ display: "flex", fontSize: 76, fontWeight: 700, marginTop: 16, lineHeight: 1.1 }}
      >
        Eleven spins. One destiny. No take-backs.
      </div>
      <div style={{ display: "flex", gap: 18, marginTop: 44 }}>
        {chips.map((c) => (
          <div
            key={c.label}
            style={{
              display: "flex",
              fontSize: 30,
              padding: "10px 24px",
              borderRadius: 999,
              border: `3px solid ${c.color}`,
              color: c.color,
            }}
          >
            {c.label}
          </div>
        ))}
      </div>
      <div style={{ display: "flex", fontSize: 28, color: "#a9b0d3", marginTop: 44 }}>
        Free to play. Every result decided by the server.
      </div>
    </div>,
    size
  );
}
