"use client";

import { Swords } from "lucide-react";
import type { PublicCharacter } from "@/lib/characters/public-view";
import { CharacterPortrait } from "@/components/character/character-portrait";
import { AlignmentBadge, RarityBadge, type Alignment, type RarityTier } from "@/components/ui/badge";
import { cn } from "@/lib/cn";

const STAT_KEYS = [
  { key: "strength", label: "Strength" },
  { key: "durability", label: "Durability" },
  { key: "speed", label: "Speed" },
  { key: "stamina", label: "Stamina" },
  { key: "intelligence", label: "Intelligence" },
  { key: "luck", label: "Luck" },
] as const;

export function VersusStage({
  hero,
  villain,
}: {
  hero: PublicCharacter | null;
  villain: PublicCharacter | null;
}) {
  if (!hero || !villain) {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-center rounded-card border border-line bg-surface-raised/30 my-6">
        <div className="flex size-14 items-center justify-center rounded-full border border-line bg-surface text-ink-muted mb-3 shadow-inner">
          <Swords className="size-7" />
        </div>
        <h3 className="font-display text-lg text-ink">Arena Standby</h3>
        <p className="text-sm text-ink-muted mt-1 max-w-[40ch]">
          {!hero && !villain
            ? "Choose both champions above to inspect their matchup metrics and prepare for combat."
            : !hero
            ? "Select a Hero or noble Antihero to meet the Villain's challenge."
            : "Select a Villain or renegade Antihero to face the Hero."}
        </p>
      </div>
    );
  }

  const heroAlignment = (hero.alignment ?? "hero") as Alignment;
  const villainAlignment = (villain.alignment ?? "villain") as Alignment;

  return (
    <section
      aria-label="Matchup Showdown"
      className="my-8 rounded-card border border-line-strong bg-surface p-6 shadow-xl"
      data-testid="versus-stage"
    >
      {/* Character-versus-Character Visual Showdown */}
      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-6 items-center border-b border-line pb-6">
        {/* HERO / DEFENDER OF MANKIND CARD */}
        <div
          className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-card border border-hero/30 bg-surface-raised"
          data-testid="versus-hero-card"
        >
          <div className="size-20 shrink-0 rounded-card border border-hero/40 overflow-hidden shadow-md">
            <CharacterPortrait
              name={hero.name}
              alignment={heroAlignment}
              className="size-full"
            />
          </div>
          <div className="flex-1 min-w-0 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 mb-1">
              <AlignmentBadge alignment={heroAlignment} />
              <RarityBadge tier={hero.rarity as RarityTier}>{hero.rarity}</RarityBadge>
            </div>
            <p className="font-display text-xl text-ink font-bold truncate">
              {hero.name}
            </p>
            {hero.playerName && (
              <p className="text-xs text-ink-faint truncate">Spun by {hero.playerName}</p>
            )}
            {hero.antiheroPath && (
              <p className="text-xs text-hero font-semibold mt-0.5">
                Chose to {hero.antiheroPath} mankind
              </p>
            )}
            <p className="text-xs font-semibold text-ink-muted mt-1">
              Score <span className="tabular-nums text-hero font-bold">{hero.score}</span>
            </p>
          </div>
        </div>

        {/* CENTER VS BADGE */}
        <div className="flex flex-col items-center justify-center">
          <div className="flex size-12 items-center justify-center rounded-full border border-line-strong bg-surface-raised text-accent font-display text-base font-bold shadow-lg ring-2 ring-accent/20">
            VS
          </div>
          <span className="text-[10px] font-bold uppercase tracking-widest text-ink-faint mt-1">
            Duel
          </span>
        </div>

        {/* VILLAIN / DESTROYER OF MANKIND CARD */}
        <div
          className="flex flex-col sm:flex-row-reverse items-center gap-4 p-4 rounded-card border border-villain/30 bg-surface-raised"
          data-testid="versus-villain-card"
        >
          <div className="size-20 shrink-0 rounded-card border border-villain/40 overflow-hidden shadow-md">
            <CharacterPortrait
              name={villain.name}
              alignment={villainAlignment}
              className="size-full"
            />
          </div>
          <div className="flex-1 min-w-0 text-center sm:text-right">
            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-1.5 mb-1">
              <RarityBadge tier={villain.rarity as RarityTier}>{villain.rarity}</RarityBadge>
              <AlignmentBadge alignment={villainAlignment} />
            </div>
            <p className="font-display text-xl text-ink font-bold truncate">
              {villain.name}
            </p>
            {villain.playerName && (
              <p className="text-xs text-ink-faint truncate">Spun by {villain.playerName}</p>
            )}
            {villain.antiheroPath && (
              <p className="text-xs text-villain font-semibold mt-0.5">
                Chose to {villain.antiheroPath} mankind
              </p>
            )}
            <p className="text-xs font-semibold text-ink-muted mt-1">
              Score <span className="tabular-nums text-villain font-bold">{villain.score}</span>
            </p>
          </div>
        </div>
      </div>

      {/* Head-to-head Stat Comparison Table */}
      <div className="pt-6">
        <h4 className="text-xs font-bold uppercase tracking-wider text-ink-faint text-center mb-4">
          Attribute Comparison
        </h4>
        <div className="space-y-3">
          {STAT_KEYS.map(({ key, label }) => {
            const heroVal = hero.stats[key];
            const villainVal = villain.stats[key];
            const heroLeads = heroVal > villainVal;
            const villainLeads = villainVal > heroVal;

            return (
              <div key={key} className="flex items-center justify-between text-sm">
                <span
                  className={cn(
                    "w-12 text-left tabular-nums font-bold",
                    heroLeads ? "text-hero font-extrabold" : "text-ink-muted"
                  )}
                >
                  {heroVal}
                </span>
                <div className="flex-1 px-4 text-center">
                  <span className="text-xs font-medium uppercase tracking-wider text-ink-faint">
                    {label}
                  </span>
                  <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-night mt-1">
                    <div
                      className={cn(
                        "h-full transition-all duration-300",
                        heroLeads ? "bg-hero" : "bg-line"
                      )}
                      style={{ width: `${(heroVal / (heroVal + villainVal)) * 100}%` }}
                    />
                    <div
                      className={cn(
                        "h-full transition-all duration-300",
                        villainLeads ? "bg-villain" : "bg-line"
                      )}
                      style={{ width: `${(villainVal / (heroVal + villainVal)) * 100}%` }}
                    />
                  </div>
                </div>
                <span
                  className={cn(
                    "w-12 text-right tabular-nums font-bold",
                    villainLeads ? "text-villain font-extrabold" : "text-ink-muted"
                  )}
                >
                  {villainVal}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
