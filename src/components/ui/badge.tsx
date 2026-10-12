import { Crown, Skull, Swords } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type Alignment = "hero" | "villain" | "antihero";

const alignmentStyles: Record<Alignment, { icon: typeof Crown; label: string; tone: string }> = {
  hero: { icon: Crown, label: "Hero", tone: "border-hero/50 bg-hero-soft text-hero" },
  villain: {
    icon: Skull,
    label: "Villain",
    tone: "border-villain/50 bg-villain-soft text-villain",
  },
  // Neutral tone from the existing palette (gold is reserved for rarity); the icon and
  // the text label carry the meaning.
  antihero: {
    icon: Swords,
    label: "Antihero",
    tone: "border-line-strong bg-surface-raised text-ink",
  },
};

export function AlignmentBadge({ alignment }: { alignment: Alignment }) {
  const { icon: Icon, label, tone } = alignmentStyles[alignment];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-control border px-2 py-0.5 text-sm font-bold",
        tone
      )}
    >
      <Icon aria-hidden className="size-4" />
      {label}
    </span>
  );
}

export type RarityTier = "common" | "uncommon" | "rare" | "epic" | "legendary";

/**
 * Rarity tones from the existing palette. The text label always carries the meaning;
 * colour only reinforces it. Gold is reserved for Epic and Legendary.
 */
const rarityTones: Record<RarityTier, string> = {
  common: "border-line-strong bg-surface-raised text-ink",
  uncommon: "border-hero/50 bg-hero-soft text-hero",
  rare: "border-villain/50 bg-villain-soft text-villain",
  epic: "border-gold/50 bg-gold-soft text-gold",
  legendary: "border-gold bg-gold-soft text-gold ring-1 ring-gold/40",
};

export function RarityBadge({ children, tier }: { children: ReactNode; tier?: RarityTier }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-control border px-2 py-0.5 text-sm font-bold",
        tier ? rarityTones[tier] : "border-gold/50 bg-gold-soft text-gold"
      )}
    >
      {children}
    </span>
  );
}
