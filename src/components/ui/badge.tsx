import { Crown, Skull } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type Alignment = "hero" | "villain";

export function AlignmentBadge({ alignment }: { alignment: Alignment }) {
  const isHero = alignment === "hero";
  const Icon = isHero ? Crown : Skull;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-bold",
        isHero
          ? "border-hero/50 bg-hero-soft text-hero"
          : "border-villain/50 bg-villain-soft text-villain"
      )}
    >
      <Icon aria-hidden className="size-4" />
      {isHero ? "Hero" : "Villain"}
    </span>
  );
}

export type RarityTier = "common" | "uncommon" | "rare" | "epic" | "legendary";

/**
 * Rarity tones from the existing palette. The text label always carries the meaning;
 * colour only reinforces it. Gold is reserved for Epic and Legendary (and the sample).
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
        "inline-flex items-center rounded-full border px-3 py-1 text-sm font-bold",
        tier ? rarityTones[tier] : "border-gold/50 bg-gold-soft text-gold"
      )}
    >
      {children}
    </span>
  );
}
