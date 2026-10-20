"use client";

import { Shield, ShieldAlert } from "lucide-react";
import type { Side } from "@/lib/battles/domain";
import { cn } from "@/lib/cn";

export function HealthBar({
  side,
  currentHP,
  maxHP,
  guardActive,
  guardBroken = false,
  label,
}: {
  side: Side;
  currentHP: number;
  maxHP: number;
  guardActive: boolean;
  guardBroken?: boolean;
  label: string;
}) {
  const isHero = side === "HERO";
  const pct = Math.max(0, Math.min(100, (currentHP / maxHP) * 100));

  const barColor = isHero ? "bg-hero" : "bg-villain";
  const bgTrack = isHero ? "bg-hero-soft" : "bg-villain-soft";
  const borderColor = isHero ? "border-hero/40" : "border-villain/40";
  const textColor = isHero ? "text-hero" : "text-villain";

  return (
    <div className="w-full">
      <div className="flex items-center justify-between text-xs mb-1.5">
        <div className="flex items-center gap-1.5">
          <span className={cn("font-bold uppercase tracking-wider", textColor)}>
            {label}
          </span>
          {guardActive && (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-control px-1.5 py-0.5 text-[11px] font-bold border",
                isHero
                  ? "border-hero/60 bg-hero-soft text-hero"
                  : "border-villain/60 bg-villain-soft text-villain"
              )}
              title="Guard Stance Active: 50% damage reduction on next incoming attack"
            >
              <Shield className="size-3" />
              <span>Guard</span>
            </span>
          )}
          {guardBroken && (
            <span
              className="inline-flex items-center gap-1 rounded-control px-1.5 py-0.5 text-[11px] font-bold border border-danger/60 bg-surface text-danger"
              title="Guard consumed"
            >
              <ShieldAlert className="size-3" />
              <span>Shattered</span>
            </span>
          )}
        </div>
        <span className="font-mono tabular-nums font-bold text-ink">
          {currentHP} / {maxHP} HP
        </span>
      </div>

      <div
        className={cn(
          "relative h-4 w-full overflow-hidden rounded-control border p-0.5",
          bgTrack,
          borderColor
        )}
      >
        <div
          role="progressbar"
          aria-valuenow={currentHP}
          aria-valuemin={0}
          aria-valuemax={maxHP}
          aria-label={`${label} Health`}
          className={cn(
            "h-full rounded-[2px] transition-all duration-300 ease-out",
            barColor
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
