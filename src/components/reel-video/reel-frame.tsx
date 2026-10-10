import type { CSSProperties, ReactNode } from "react";
import { CharacterCrest } from "@/components/character/character-crest";
import { REEL_TEMPLATE, TIER_COLOURS } from "@/config/reel-template";
import { SPIN_EASING } from "@/lib/client/audio";
import { reelTimeline, sceneAt, type ReelScript, type Scene } from "@/lib/reels/script";

/**
 * One frame of the reel (Phase 12, ADR-031). Pure: the picture is a function of the
 * frozen script and the frame number only (no clock, no randomness, no data fetching),
 * so every render of a job is identical and the frame can be unit-tested without a
 * browser. The Remotion composition (`remotion/`) passes `useCurrentFrame()` in.
 *
 * Layout keeps text inside Instagram's safe area (clear of the top 220 px and the
 * bottom 380 px, where the app draws its own controls).
 */

const C = REEL_TEMPLATE.colours;
const W = REEL_TEMPLATE.width;
const H = REEL_TEMPLATE.height;

export type ReelFonts = { display: string; body: string };
export const DEFAULT_FONTS: ReelFonts = {
  display: "Grenze, Georgia, serif",
  body: "'Atkinson Hyperlegible', system-ui, sans-serif",
};

const ALIGNMENT_COLOUR = { hero: C.hero, villain: C.villain, antihero: C.antihero } as const;
const ALIGNMENT_LABEL = { hero: "Hero", villain: "Villain", antihero: "Antihero" } as const;
const RARITY_LABEL = {
  common: "Common",
  uncommon: "Uncommon",
  rare: "Rare",
  epic: "Epic",
  legendary: "Legendary",
} as const;
const RARITY_COLOUR = {
  common: C.inkMuted,
  uncommon: C.hero,
  rare: C.villain,
  epic: C.villain,
  legendary: C.gold,
} as const;

// --- Easing helpers -----------------------------------------------------------

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const ramp = (frame: number, start: number, length: number) => clamp((frame - start) / length);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

function bezier(p1: number, p2: number, s: number) {
  const u = 1 - s;
  return 3 * u * u * s * p1 + 3 * u * s * s * p2 + s * s * s;
}

/** The site's spin easing (SPIN_EASING), solved for x by bisection. */
export function spinProgress(t: number): number {
  const x = clamp(t);
  const [x1, y1, x2, y2] = SPIN_EASING;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (bezier(x1, x2, mid) < x) lo = mid;
    else hi = mid;
  }
  return bezier(y1, y2, (lo + hi) / 2);
}

/** A short overshoot when a result lands. */
const pop = (t: number) => (t < 0 || t > 8 ? 1 : 1 + 0.12 * Math.sin((Math.PI * t) / 8));

// --- Pieces -------------------------------------------------------------------

function Fill({ children, style }: { children?: ReactNode; style?: CSSProperties }) {
  return <div style={{ position: "absolute", inset: 0, ...style }}>{children}</div>;
}

function Header({
  script,
  landed,
  fonts,
  accent,
}: {
  script: ReelScript;
  landed: number;
  fonts: ReelFonts;
  accent: string;
}) {
  return (
    <div
      style={{
        position: "absolute",
        top: 230,
        left: 80,
        right: 80,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
      }}
    >
      <span style={{ fontFamily: fonts.display, fontSize: 56, color: C.ink, letterSpacing: 1 }}>
        Spin<span style={{ color: accent }}>Destiny</span>
      </span>
      <span style={{ display: "flex", gap: 10 }} data-testid="progress">
        {script.reveals.map((r, i) => (
          <span
            key={r.wheel}
            style={{
              width: 22,
              height: 22,
              borderRadius: 11,
              background: i < landed ? accent : "transparent",
              border: `3px solid ${i < landed ? accent : C.line}`,
            }}
          />
        ))}
      </span>
    </div>
  );
}

function Caption({ text, t, fonts }: { text: string; t: number; fonts: ReelFonts }) {
  const shown = easeOut(ramp(t, 0, 8));
  return (
    <div
      data-testid="caption"
      style={{
        margin: "0 auto",
        maxWidth: 880,
        padding: "28px 40px",
        borderRadius: 36,
        background: C.ink,
        color: C.nightDeep,
        fontFamily: fonts.body,
        fontWeight: 700,
        fontSize: 52,
        lineHeight: 1.2,
        textAlign: "center",
        opacity: shown,
        transform: `translateY(${(1 - shown) * 40}px) rotate(${(1 - shown) * -2}deg)`,
      }}
    >
      {text}
    </div>
  );
}

const ITEM = 280;

function SlotStrip({
  items,
  progress,
  colour,
  scale,
  fonts,
}: {
  items: string[];
  progress: number;
  colour: string;
  scale: number;
  fonts: ReelFonts;
}) {
  const offset = progress * (items.length - 1) * ITEM;
  const longest = Math.max(...items.map((i) => i.length));
  const size = longest > 14 ? 92 : longest > 8 ? 116 : 170;
  return (
    <div
      style={{
        position: "relative",
        height: ITEM,
        margin: "0 60px",
        overflow: "hidden",
        borderRadius: 40,
        background: C.surface,
        border: `6px solid ${colour}`,
        boxShadow: `0 0 80px ${colour}55, inset 0 0 60px ${C.nightDeep}`,
      }}
    >
      <div style={{ transform: `translateY(${-offset}px)` }}>
        {items.map((item, i) => (
          <div
            key={i}
            style={{
              height: ITEM,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "0 40px",
              fontFamily: fonts.display,
              fontSize: size,
              lineHeight: 1,
              textAlign: "center",
              color: i === items.length - 1 && progress >= 1 ? colour : C.ink,
              transform: i === items.length - 1 ? `scale(${scale})` : undefined,
            }}
          >
            {item}
          </div>
        ))}
      </div>
    </div>
  );
}

function BuildSoFar({
  script,
  landed,
  fonts,
}: {
  script: ReelScript;
  landed: number;
  fonts: ReelFonts;
}) {
  const done = script.reveals.slice(0, landed).filter((r) => r.kind !== "alignment");
  if (done.length === 0) return null;
  return (
    <div
      data-testid="build"
      style={{
        position: "absolute",
        left: 80,
        right: 80,
        top: 1240,
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: "14px 40px",
        fontFamily: fonts.body,
        fontSize: 34,
        color: C.inkMuted,
      }}
    >
      {done.map((r) => (
        <div key={r.wheel} style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
          <span>{r.wheelLabel}</span>
          <span
            style={{
              color: r.kind === "trait" ? (TIER_COLOURS[r.detail] ?? C.ink) : C.ink,
              fontWeight: 700,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              maxWidth: 260,
            }}
          >
            {r.display}
          </span>
        </div>
      ))}
    </div>
  );
}

function RevealScene({
  script,
  scene,
  local,
  landed,
  fonts,
}: {
  script: ReelScript;
  scene: Extract<Scene, { kind: "reveal" }>;
  local: number;
  landed: number;
  fonts: ReelFonts;
}) {
  const reveal = script.reveals[scene.index]!;
  const alignment = reveal.kind === "alignment";
  const progress = spinProgress(local / scene.spin);
  const sinceLanding = local - scene.spin;
  const colour = alignment
    ? sinceLanding >= 0
      ? ALIGNMENT_COLOUR[script.alignment]
      : C.gold
    : reveal.kind === "trait"
      ? (TIER_COLOURS[reveal.detail] ?? C.hero)
      : C.hero;
  const flash = alignment && sinceLanding >= 0 ? Math.max(0, 0.85 - sinceLanding / 12) : 0;
  return (
    <>
      <div style={{ position: "absolute", top: 420, left: 0, right: 0, textAlign: "center" }}>
        <div style={{ fontFamily: fonts.body, fontSize: 40, color: C.inkMuted }}>
          {alignment ? "And finally…" : `${scene.index + 1} of ${script.reveals.length}`}
        </div>
        <div style={{ fontFamily: fonts.display, fontSize: alignment ? 120 : 104, color: C.ink }}>
          {reveal.wheelLabel}
        </div>
      </div>
      <div style={{ position: "absolute", top: 660, left: 0, right: 0 }}>
        <SlotStrip
          items={reveal.strip}
          progress={progress}
          colour={colour}
          scale={pop(sinceLanding)}
          fonts={fonts}
        />
      </div>
      {sinceLanding >= 2 && (
        <div style={{ position: "absolute", top: 1000, left: 60, right: 60 }}>
          <Caption text={reveal.reaction} t={sinceLanding - 2} fonts={fonts} />
        </div>
      )}
      {!alignment && <BuildSoFar script={script} landed={landed} fonts={fonts} />}
      {flash > 0 && <Fill style={{ background: "#ffffff", opacity: flash }} />}
    </>
  );
}

function Chip({ text, colour, fonts }: { text: string; colour: string; fonts: ReelFonts }) {
  return (
    <span
      style={{
        padding: "10px 28px",
        borderRadius: 999,
        border: `4px solid ${colour}`,
        color: colour,
        fontFamily: fonts.body,
        fontWeight: 700,
        fontSize: 38,
      }}
    >
      {text}
    </span>
  );
}

function CardScene({
  script,
  local,
  fonts,
}: {
  script: ReelScript;
  local: number;
  fonts: ReelFonts;
}) {
  const enter = (start: number) => {
    const t = easeOut(ramp(local, start, 10));
    return { opacity: t, transform: `translateY(${(1 - t) * 30}px)` };
  };
  const alignmentText =
    ALIGNMENT_LABEL[script.alignment] +
    (script.antiheroPath ? ` · ${script.antiheroPath === "save" ? "Saviour" : "Destroyer"}` : "");
  return (
    <div style={{ position: "absolute", top: 330, left: 70, right: 70 }} data-testid="card">
      <div style={{ display: "flex", gap: 40, alignItems: "center", ...enter(0) }}>
        <div
          style={{ width: 260, height: 260, borderRadius: 40, overflow: "hidden", flexShrink: 0 }}
        >
          <CharacterCrest alignment={script.alignment} />
        </div>
        <div>
          <div style={{ fontFamily: fonts.display, fontSize: 84, lineHeight: 1.02, color: C.ink }}>
            {script.name}
          </div>
          <div style={{ display: "flex", gap: 16, marginTop: 20, flexWrap: "wrap" }}>
            <Chip text={alignmentText} colour={ALIGNMENT_COLOUR[script.alignment]} fonts={fonts} />
            <Chip
              text={RARITY_LABEL[script.rarity]}
              colour={RARITY_COLOUR[script.rarity]}
              fonts={fonts}
            />
          </div>
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 20, marginTop: 40, ...enter(6) }}>
        <span
          style={{ fontFamily: fonts.display, fontSize: 150, color: RARITY_COLOUR[script.rarity] }}
        >
          {script.score}
        </span>
        <span style={{ fontFamily: fonts.body, fontSize: 40, color: C.inkMuted }}>score</span>
      </div>
      <div style={{ marginTop: 20, display: "grid", gap: 14 }}>
        {script.stats.map((s, i) => (
          <div
            key={s.id}
            style={{
              display: "grid",
              gridTemplateColumns: "260px 1fr 90px",
              alignItems: "center",
              gap: 20,
              fontFamily: fonts.body,
              fontSize: 36,
              color: C.inkMuted,
              ...enter(10 + i * 3),
            }}
          >
            <span>{s.label}</span>
            <span style={{ height: 18, borderRadius: 9, background: C.surfaceRaised }}>
              <span
                style={{
                  display: "block",
                  height: 18,
                  borderRadius: 9,
                  width: `${s.value * easeOut(ramp(local, 14 + i * 3, 16))}%`,
                  background: s.value >= 86 ? C.gold : C.hero,
                }}
              />
            </span>
            <span style={{ color: C.ink, fontWeight: 700, textAlign: "right" }}>{s.value}</span>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 34, display: "grid", gap: 12 }}>
        {script.traits.map((t, i) => (
          <div
            key={t.id}
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 24,
              fontFamily: fonts.body,
              fontSize: 36,
              color: C.inkMuted,
              ...enter(32 + i * 3),
            }}
          >
            <span>{t.label}</span>
            <span style={{ color: TIER_COLOURS[t.tier] ?? C.ink, fontWeight: 700 }}>{t.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function CenterText({ children, top = 640 }: { children: ReactNode; top?: number }) {
  return (
    <div style={{ position: "absolute", top, left: 80, right: 80, textAlign: "center" }}>
      {children}
    </div>
  );
}

// --- Frame ---------------------------------------------------------------------

export function ReelFrame({
  script,
  frame,
  fonts = DEFAULT_FONTS,
}: {
  script: ReelScript;
  frame: number;
  fonts?: ReelFonts;
}) {
  const timeline = reelTimeline(script);
  const scene = sceneAt(timeline, frame);
  const local = frame - scene.from;
  const landed = timeline.scenes.filter(
    (s) => s.kind === "reveal" && frame >= s.from + s.spin
  ).length;
  const alignmentLanded = landed === script.reveals.length;
  const accent = alignmentLanded ? ALIGNMENT_COLOUR[script.alignment] : C.hero;

  let body: ReactNode;
  switch (scene.kind) {
    case "hook": {
      const t = easeOut(ramp(local, 0, 14));
      body = (
        <CenterText top={620}>
          <div
            data-testid="hook"
            style={{
              fontFamily: fonts.display,
              fontSize: 112,
              lineHeight: 1.05,
              color: C.ink,
              opacity: t,
              transform: `scale(${0.9 + 0.1 * t})`,
            }}
          >
            {script.hook}
          </div>
          <div
            style={{
              marginTop: 48,
              fontFamily: fonts.body,
              fontSize: 40,
              color: C.inkMuted,
              opacity: ramp(local, 18, 12),
            }}
          >
            Every result decided by the server. No rerolls.
          </div>
        </CenterText>
      );
      break;
    }
    case "reveal":
      body = (
        <RevealScene script={script} scene={scene} local={local} landed={landed} fonts={fonts} />
      );
      break;
    case "path": {
      const destroy = script.antiheroPath === "destroy";
      const colour = destroy ? C.danger : C.hero;
      const t = easeOut(ramp(local, 6, 12));
      body = (
        <CenterText top={560}>
          <div style={{ fontFamily: fonts.body, fontSize: 44, color: C.inkMuted }}>
            The Antihero chose
          </div>
          <div
            data-testid="path"
            style={{
              fontFamily: fonts.display,
              fontSize: 140,
              lineHeight: 1,
              marginTop: 24,
              color: colour,
              opacity: t,
              transform: `scale(${pop(local - 6)})`,
            }}
          >
            {script.path?.title}
          </div>
          {local >= 18 && (
            <div style={{ marginTop: 80 }}>
              <Caption text={script.path?.reaction ?? ""} t={local - 18} fonts={fonts} />
            </div>
          )}
        </CenterText>
      );
      break;
    }
    case "card":
      body = <CardScene script={script} local={local} fonts={fonts} />;
      break;
    case "verdict":
      body = (
        <>
          <CenterText top={420}>
            <div
              style={{
                width: 220,
                height: 220,
                margin: "0 auto",
                borderRadius: 36,
                overflow: "hidden",
              }}
            >
              <CharacterCrest alignment={script.alignment} />
            </div>
            <div style={{ marginTop: 24, fontFamily: fonts.display, fontSize: 80, color: C.ink }}>
              {script.name}
            </div>
            <div
              style={{ fontFamily: fonts.body, fontSize: 40, color: RARITY_COLOUR[script.rarity] }}
            >
              {RARITY_LABEL[script.rarity]} · {script.score} points
            </div>
          </CenterText>
          <div
            data-testid="verdict"
            style={{
              position: "absolute",
              top: 960,
              left: 60,
              right: 60,
              display: "grid",
              gap: 36,
            }}
          >
            {script.verdict.map((line, i) =>
              local >= 6 + i * 30 ? (
                <Caption key={i} text={line} t={local - 6 - i * 30} fonts={fonts} />
              ) : null
            )}
          </div>
        </>
      );
      break;
    case "closing": {
      const t = easeOut(ramp(local, 0, 12));
      body = (
        <CenterText top={600}>
          <div
            style={{
              fontFamily: fonts.display,
              fontSize: 132,
              lineHeight: 1,
              color: C.ink,
              opacity: t,
            }}
          >
            Spin<span style={{ color: accent }}>Destiny</span>
          </div>
          <div style={{ marginTop: 40, fontFamily: fonts.body, fontSize: 56, color: C.ink }}>
            {script.closing.text}
          </div>
          {script.closing.site && (
            <div style={{ marginTop: 18, fontFamily: fonts.body, fontSize: 48, color: accent }}>
              {script.closing.site}
            </div>
          )}
          <div
            style={{
              marginTop: 80,
              fontFamily: fonts.body,
              fontSize: 32,
              color: C.inkMuted,
              lineHeight: 1.4,
            }}
          >
            Fictional character. Every result in this video was decided and recorded by the server.
          </div>
        </CenterText>
      );
      break;
    }
  }

  return (
    <div
      style={{
        position: "relative",
        width: W,
        height: H,
        overflow: "hidden",
        background: `radial-gradient(ellipse 120% 70% at 50% 38%, ${accent}2e 0%, ${C.night} 55%, ${C.nightDeep} 100%)`,
        color: C.ink,
      }}
    >
      {scene.kind !== "closing" && (
        <Header script={script} landed={landed} fonts={fonts} accent={accent} />
      )}
      {body}
    </div>
  );
}
