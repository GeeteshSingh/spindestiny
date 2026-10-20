"use client";

import { Crown, Scale, Skull, Zap } from "lucide-react";
import type { RealmPowerMeasure } from "@/lib/leaderboard/power-measure";
import { cn } from "@/lib/cn";

export function AlignmentPowerGraph({
  power,
  className,
}: {
  power: RealmPowerMeasure;
  className?: string;
}) {
  const { hero, villain, antihero, totalRealmScore, totalCharacters } = power;
  const isEmpty = totalRealmScore === 0;

  return (
    <section
      aria-labelledby="power-measure-title"
      className={cn(
        "rounded-card border border-line-strong bg-surface p-6 shadow-xl my-8",
        className
      )}
      data-testid="alignment-power-graph"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-line pb-4 mb-6">
        <div>
          <div className="flex items-center gap-2">
            <Zap className="size-4 text-accent" />
            <span className="text-xs font-bold uppercase tracking-widest text-accent">
              Realm Analytics
            </span>
          </div>
          <h2 id="power-measure-title" className="font-display text-2xl text-ink font-bold mt-0.5">
            Overall Power Measure
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Distribution of cumulative power and alignment influence across the realm.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto rounded-full border border-line bg-surface-raised px-3.5 py-1.5 shadow-inner">
          <span className="text-xs font-medium text-ink-muted">Total Realm Power:</span>
          <span className="text-sm font-bold font-display text-accent tabular-nums">
            {totalRealmScore.toLocaleString()} pts
          </span>
          <span className="text-xs text-ink-faint">({totalCharacters} champions)</span>
        </div>
      </div>

      {/* Unified Panoramic Spectrum Bar (Shows Antihero Grey Blending Between Hero and Villain) */}
      <div className="mb-8">
        <div className="flex items-center justify-between text-xs text-ink-faint mb-1.5">
          <span className="font-semibold text-hero">Hero Bastion</span>
          <span className="font-semibold text-ink-muted">The Grey Divide</span>
          <span className="font-semibold text-villain">Villain Dominion</span>
        </div>

        <div
          role="region"
          aria-label="Alignment power distribution spectrum"
          className="flex h-4 w-full overflow-hidden rounded-full border border-line bg-surface-raised shadow-inner"
        >
          {isEmpty ? (
            <div className="h-full w-full bg-line-strong" title="No recorded power yet" />
          ) : (
            <>
              {/* Hero Segment */}
              <div
                style={{ width: `${hero.percentage}%` }}
                className="h-full bg-hero transition-all duration-500 motion-safe:transition-all"
                title={`Hero Power: ${hero.percentage}%`}
              />
              {/* Antihero Segment: Grey with Hero/Villain blended gradients */}
              <div
                style={{ width: `${antihero.percentage}%` }}
                className="h-full bg-gradient-to-r from-hero/40 via-stone-400 to-villain/40 transition-all duration-500 motion-safe:transition-all"
                title={`Antihero Power (Grey Blend): ${antihero.percentage}%`}
              />
              {/* Villain Segment */}
              <div
                style={{ width: `${villain.percentage}%` }}
                className="h-full bg-villain transition-all duration-500 motion-safe:transition-all"
                title={`Villain Power: ${villain.percentage}%`}
              />
            </>
          )}
        </div>
      </div>

      {/* Three Comparative Power Bars */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* 1. HERO POWER BAR */}
        <div
          className="flex flex-col justify-between rounded-card border border-hero/30 bg-surface-raised p-4 shadow-sm"
          data-testid="hero-power-bar"
        >
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-hero">
                <Crown className="size-4" /> Hero Power
              </span>
              <span className="text-xs font-extrabold text-hero tabular-nums bg-hero/10 border border-hero/30 rounded-full px-2 py-0.5">
                {hero.percentage}%
              </span>
            </div>

            <p className="font-display text-2xl font-bold text-ink tabular-nums">
              {hero.totalScore.toLocaleString()}{" "}
              <span className="text-xs font-normal text-ink-muted">pts</span>
            </p>
            <p className="text-xs text-ink-faint mt-0.5">
              {hero.averageScore} avg score · {hero.characterCount} champions
            </p>
          </div>

          <div className="mt-4">
            <div
              role="progressbar"
              aria-label="Hero power share"
              aria-valuenow={hero.percentage}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2.5 w-full overflow-hidden rounded-full bg-night/60 border border-line"
            >
              <div
                className="h-full bg-hero rounded-full transition-all duration-500 motion-safe:transition-all"
                style={{ width: `${hero.percentage}%` }}
              />
            </div>
          </div>
        </div>

        {/* 2. ANTIHERO POWER BAR (GREY BLENDED WITH HERO & VILLAIN) */}
        <div
          className="relative flex flex-col justify-between rounded-card border border-line-strong bg-surface-raised p-4 shadow-sm overflow-hidden"
          data-testid="antihero-power-bar"
        >
          {/* Subtle dual-color ambient blend from Hero to Villain */}
          <div className="absolute inset-0 pointer-events-none opacity-20 bg-gradient-to-r from-hero/20 via-transparent to-villain/20" />

          <div className="relative">
            <div className="flex items-center justify-between mb-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-muted">
                <Scale className="size-4 text-stone-400" /> Antihero Power
              </span>
              <span className="text-xs font-extrabold text-ink tabular-nums bg-stone-500/20 border border-stone-500/40 rounded-full px-2 py-0.5">
                {antihero.percentage}%
              </span>
            </div>

            <p className="font-display text-2xl font-bold text-ink tabular-nums">
              {antihero.totalScore.toLocaleString()}{" "}
              <span className="text-xs font-normal text-ink-muted">pts</span>
            </p>
            <p className="text-xs text-ink-faint mt-0.5">
              {antihero.averageScore} avg score · {antihero.characterCount} champions
            </p>
            <span className="inline-block mt-1 text-[11px] font-medium text-stone-400 italic">
              Grey Path · Blends Light & Shadow
            </span>
          </div>

          <div className="relative mt-4">
            <div
              role="progressbar"
              aria-label="Antihero power share"
              aria-valuenow={antihero.percentage}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2.5 w-full overflow-hidden rounded-full bg-night/60 border border-line"
            >
              {/* Grey bar blended with hero & villain accents */}
              <div
                className="h-full bg-gradient-to-r from-hero/40 via-stone-400 to-villain/40 rounded-full transition-all duration-500 motion-safe:transition-all border-y border-stone-400/30"
                style={{ width: `${antihero.percentage}%` }}
              />
            </div>
          </div>
        </div>

        {/* 3. VILLAIN POWER BAR */}
        <div
          className="flex flex-col justify-between rounded-card border border-villain/30 bg-surface-raised p-4 shadow-sm"
          data-testid="villain-power-bar"
        >
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-villain">
                <Skull className="size-4" /> Villain Power
              </span>
              <span className="text-xs font-extrabold text-villain tabular-nums bg-villain/10 border border-villain/30 rounded-full px-2 py-0.5">
                {villain.percentage}%
              </span>
            </div>

            <p className="font-display text-2xl font-bold text-ink tabular-nums">
              {villain.totalScore.toLocaleString()}{" "}
              <span className="text-xs font-normal text-ink-muted">pts</span>
            </p>
            <p className="text-xs text-ink-faint mt-0.5">
              {villain.averageScore} avg score · {villain.characterCount} champions
            </p>
          </div>

          <div className="mt-4">
            <div
              role="progressbar"
              aria-label="Villain power share"
              aria-valuenow={villain.percentage}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2.5 w-full overflow-hidden rounded-full bg-night/60 border border-line"
            >
              <div
                className="h-full bg-villain rounded-full transition-all duration-500 motion-safe:transition-all"
                style={{ width: `${villain.percentage}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
