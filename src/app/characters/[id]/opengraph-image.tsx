import { notFound } from "next/navigation";
import { ImageResponse } from "next/og";
import { CREST_COLOURS } from "@/components/character/character-crest";
import { pathLabel } from "@/lib/client/character-card-data";
import { capitalize } from "@/lib/format";
import { getPublicCharacter } from "@/lib/server/public-data";

export const alt = "A SpinDestiny character: name, alignment, rarity and score";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Social preview for a public character. Same visibility rule as the page: 404 otherwise. */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const character = await getPublicCharacter(id);
  if (!character) notFound();

  const { main: accent, soft } = CREST_COLOURS[character.alignment];
  const gold = character.rarity === "epic" || character.rarity === "legendary";

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        background: "#0a0e1f",
        color: "#e8eaf6",
        fontFamily: "sans-serif",
      }}
    >
      <div
        style={{
          width: 380,
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: soft,
        }}
      >
        <svg width="260" height="300" viewBox="48 28 104 142">
          <path
            d="M100 28 152 46v46c0 34-22 60-52 78-30-18-52-44-52-78V46z"
            fill="#0a0e1f"
            stroke={accent}
            strokeWidth="3"
          />
        </svg>
      </div>
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0 64px",
          gap: 24,
        }}
      >
        <div style={{ display: "flex", gap: 16, fontSize: 30, fontWeight: 700 }}>
          <span
            style={{
              color: accent,
              border: `2px solid ${accent}`,
              borderRadius: 999,
              padding: "6px 22px",
            }}
          >
            {capitalize(character.alignment)}
          </span>
          <span
            style={{
              color: gold ? "#e0b354" : "#e8eaf6",
              border: `2px solid ${gold ? "#e0b354" : "#3d4a85"}`,
              borderRadius: 999,
              padding: "6px 22px",
            }}
          >
            {capitalize(character.rarity)}
          </span>
        </div>
        <div style={{ display: "flex", fontSize: 68, fontWeight: 700, lineHeight: 1.1 }}>
          {character.name}
        </div>
        {character.antiheroPath ? (
          <div style={{ display: "flex", fontSize: 32, color: "#e8eaf6" }}>
            {pathLabel(character.antiheroPath)}
          </div>
        ) : null}
        <div style={{ display: "flex", fontSize: 36, color: "#a9b0d3" }}>
          Score&nbsp;<span style={{ color: "#e8eaf6", fontWeight: 700 }}>{character.score}</span>
        </div>
        <div style={{ display: "flex", fontSize: 28, color: "#8a92bd", marginTop: 24 }}>
          SpinDestiny
        </div>
      </div>
    </div>,
    size
  );
}
