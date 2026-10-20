"use client";

import { Crown, Shield, Skull, Swords, Trophy } from "lucide-react";
import type { PublicBattleParticipant } from "@/lib/battles/repository";
import type { Side } from "@/lib/battles/domain";
import { CharacterPortrait } from "@/components/character/character-portrait";
import { AlignmentBadge, type Alignment } from "@/components/ui/badge";
import { HealthBar } from "./health-bar";
import { cn } from "@/lib/cn";

export function DuelHud({
  hero,
  villain,
  heroHP,
  villainHP,
  heroGuard,
  villainGuard,
  heroGuardBroken,
  villainGuardBroken,
  currentRound,
  isEnded,
  winnerSide,
  lastActionText,
  activeSide,
  eventImpact,
}: {
  hero: PublicBattleParticipant;
  villain: PublicBattleParticipant;
  heroHP: number;
  villainHP: number;
  heroGuard: boolean;
  villainGuard: boolean;
  heroGuardBroken?: boolean;
  villainGuardBroken?: boolean;
  currentRound: number;
  isEnded: boolean;
  winnerSide?: Side;
  lastActionText?: string;
  activeSide?: Side | null;
  eventImpact?: "hit" | "blocked" | "guard" | null;
}) {
  const heroDead = heroHP === 0;
  const villainDead = villainHP === 0;
  const heroWon = isEnded && winnerSide === "HERO";
  const villainWon = isEnded && winnerSide === "VILLAIN";

  const heroAlignment = (hero.snapshot.originalAlignment ?? hero.snapshot.alignment ?? "hero") as Alignment;
  const villainAlignment = (villain.snapshot.originalAlignment ?? villain.snapshot.alignment ?? "villain") as Alignment;

  const isHeroAttacking = activeSide === "HERO" && eventImpact !== "guard";
  const isVillainAttacking = activeSide === "VILLAIN" && eventImpact !== "guard";
  const isHeroHit = activeSide === "VILLAIN" && eventImpact === "hit";
  const isVillainHit = activeSide === "HERO" && eventImpact === "hit";
  const isHeroBlocked = activeSide === "VILLAIN" && eventImpact === "blocked";
  const isVillainBlocked = activeSide === "HERO" && eventImpact === "blocked";
  const isHeroGuarding = activeSide === "HERO" && eventImpact === "guard";
  const isVillainGuarding = activeSide === "VILLAIN" && eventImpact === "guard";

  return (
    <div
      className="relative rounded-card border border-line-strong bg-surface p-6 shadow-2xl overflow-hidden"
      data-testid="duel-hud"
    >
      {/* Background ambient lighting */}
      <div className="absolute inset-0 pointer-events-none opacity-20">
        <div className="absolute left-0 top-0 size-72 rounded-full bg-hero blur-3xl -translate-x-1/2 -translate-y-1/2" />
        <div className="absolute right-0 top-0 size-72 rounded-full bg-villain blur-3xl translate-x-1/2 -translate-y-1/2" />
      </div>

      <div className="relative grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] gap-6 items-center">
        {/* HERO COLUMN */}
        <div
          data-testid="duel-hero-panel"
          data-combat-active={isHeroAttacking ? "attacker" : isHeroHit ? "hit" : isHeroBlocked ? "blocked" : undefined}
          className={cn(
            "flex flex-col sm:flex-row items-center sm:items-start gap-4 p-4 rounded-card border transition-all duration-300",
            // Base vs Victory vs Damage styling
            heroWon
              ? "border-gold/80 bg-gold-soft/30 ring-2 ring-gold/50 shadow-xl"
              : isHeroAttacking
              ? "border-hero ring-2 ring-hero/50 bg-hero/10 motion-safe:scale-[1.02]"
              : isHeroHit
              ? "border-villain/70 bg-villain/10 ring-1 ring-villain/40 motion-safe:animate-pulse"
              : isHeroBlocked
              ? "border-hero/60 bg-hero/15 ring-2 ring-hero/40"
              : isHeroGuarding
              ? "border-accent ring-2 ring-accent/40 bg-surface-raised"
              : "border-hero/30 bg-surface-raised",
            heroDead && "opacity-50 grayscale"
          )}
        >
          <div className="relative size-20 shrink-0 rounded-card border border-hero/40 overflow-hidden shadow-md">
            <CharacterPortrait
              name={hero.snapshot.name}
              alignment={heroAlignment}
              portraitUrl={hero.snapshot.portraitUrl}
              className="size-full"
            />
            {heroWon && (
              <div className="absolute top-1 right-1 bg-gold text-on-accent p-1 rounded-full shadow">
                <Trophy className="size-3.5" />
              </div>
            )}
            {heroGuard && (
              <div className="absolute bottom-1 right-1 bg-night/80 border border-hero text-hero p-1 rounded-full shadow" title="Guard Active">
                <Shield className="size-3" />
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0 w-full text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-hero flex items-center gap-1">
                <Crown className="size-3" /> Hero Side
              </span>
              <AlignmentBadge alignment={heroAlignment} />
              {heroWon && (
                <span className="text-xs font-bold uppercase tracking-wider text-gold flex items-center gap-0.5">
                  <Trophy className="size-3" /> Victor
                </span>
              )}
            </div>
            <h2 className="font-display text-xl text-ink font-bold truncate mt-1">
              {hero.snapshot.name}
            </h2>
            {hero.snapshot.playerName && (
              <p className="text-xs text-ink-faint truncate">Spun by {hero.snapshot.playerName}</p>
            )}
            {hero.snapshot.antiheroPath && (
              <p className="text-xs text-hero font-medium mt-0.5">
                Chose to {hero.snapshot.antiheroPath} mankind
              </p>
            )}

            <div className="mt-3">
              <HealthBar
                side="HERO"
                label="Hero HP"
                currentHP={heroHP}
                maxHP={hero.startingHealth}
                guardActive={heroGuard}
                guardBroken={heroGuardBroken}
              />
            </div>
          </div>
        </div>

        {/* CENTER ROUND / ACTION BADGE */}
        <div className="flex flex-col items-center justify-center px-4 text-center">
          <div className="rounded-full border border-line-strong bg-surface-raised px-4 py-1 text-xs font-bold uppercase tracking-widest text-ink-muted shadow-inner">
            {isEnded ? "Combat Concluded" : `Round ${currentRound} / 20`}
          </div>

          <div className="my-2 font-display text-2xl font-bold tracking-tight text-accent">
            {isEnded ? (
              <span className="text-gold flex items-center gap-1.5 font-display text-xl">
                <Trophy className="size-5" /> Decided
              </span>
            ) : (
              <span className="flex items-center gap-1">
                <Swords className="size-5 text-accent" /> VS
              </span>
            )}
          </div>

          {lastActionText && (
            <p className="text-xs text-ink-muted max-w-[200px] italic font-medium">
              {lastActionText}
            </p>
          )}
        </div>

        {/* VILLAIN COLUMN */}
        <div
          data-testid="duel-villain-panel"
          data-combat-active={isVillainAttacking ? "attacker" : isVillainHit ? "hit" : isVillainBlocked ? "blocked" : undefined}
          className={cn(
            "flex flex-col sm:flex-row-reverse items-center sm:items-start gap-4 p-4 rounded-card border transition-all duration-300",
            villainWon
              ? "border-gold/80 bg-gold-soft/30 ring-2 ring-gold/50 shadow-xl"
              : isVillainAttacking
              ? "border-villain ring-2 ring-villain/50 bg-villain/10 motion-safe:scale-[1.02]"
              : isVillainHit
              ? "border-hero/70 bg-hero/10 ring-1 ring-hero/40 motion-safe:animate-pulse"
              : isVillainBlocked
              ? "border-villain/60 bg-villain/15 ring-2 ring-villain/40"
              : isVillainGuarding
              ? "border-accent ring-2 ring-accent/40 bg-surface-raised"
              : "border-villain/30 bg-surface-raised",
            villainDead && "opacity-50 grayscale"
          )}
        >
          <div className="relative size-20 shrink-0 rounded-card border border-villain/40 overflow-hidden shadow-md">
            <CharacterPortrait
              name={villain.snapshot.name}
              alignment={villainAlignment}
              portraitUrl={villain.snapshot.portraitUrl}
              className="size-full"
            />
            {villainWon && (
              <div className="absolute top-1 left-1 bg-gold text-on-accent p-1 rounded-full shadow">
                <Trophy className="size-3.5" />
              </div>
            )}
            {villainGuard && (
              <div className="absolute bottom-1 left-1 bg-night/80 border border-villain text-villain p-1 rounded-full shadow" title="Guard Active">
                <Shield className="size-3" />
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0 w-full text-center sm:text-right">
            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-1.5">
              {villainWon && (
                <span className="text-xs font-bold uppercase tracking-wider text-gold flex items-center gap-0.5">
                  <Trophy className="size-3" /> Victor
                </span>
              )}
              <AlignmentBadge alignment={villainAlignment} />
              <span className="text-xs font-bold uppercase tracking-wider text-villain flex items-center gap-1">
                <Skull className="size-3" /> Villain Side
              </span>
            </div>
            <h2 className="font-display text-xl text-ink font-bold truncate mt-1">
              {villain.snapshot.name}
            </h2>
            {villain.snapshot.playerName && (
              <p className="text-xs text-ink-faint truncate">Spun by {villain.snapshot.playerName}</p>
            )}
            {villain.snapshot.antiheroPath && (
              <p className="text-xs text-villain font-medium mt-0.5">
                Chose to {villain.snapshot.antiheroPath} mankind
              </p>
            )}

            <div className="mt-3">
              <HealthBar
                side="VILLAIN"
                label="Villain HP"
                currentHP={villainHP}
                maxHP={villain.startingHealth}
                guardActive={villainGuard}
                guardBroken={villainGuardBroken}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
