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

export function RarityBadge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full border border-gold/50 bg-gold-soft px-3 py-1 text-sm font-bold text-gold">
      {children}
    </span>
  );
}
