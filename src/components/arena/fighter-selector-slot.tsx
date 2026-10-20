"use client";

import { Crown, Skull, RefreshCw, Trash2, Plus } from "lucide-react";
import type { PublicCharacter } from "@/lib/characters/public-view";
import { AlignmentBadge, RarityBadge } from "@/components/ui/badge";
import { CharacterCrest } from "@/components/character/character-crest";
import { StatBar } from "@/components/character/stat-bar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export function FighterSelectorSlot({
  alignment,
  character,
  onOpenPicker,
  onClear,
}: {
  alignment: "HERO" | "VILLAIN";
  character: PublicCharacter | null;
  onOpenPicker: () => void;
  onClear: () => void;
}) {
  const isHero = alignment === "HERO";
  const alignLabel = isHero ? "Hero" : "Villain";
  const Icon = isHero ? Crown : Skull;

  if (!character) {
    return (
      <div
        className={cn(
          "relative flex flex-col items-center justify-center rounded-card border-2 border-dashed p-8 text-center transition-colors min-h-[380px] bg-surface",
          isHero
            ? "border-hero/40 hover:border-hero/80 hover:bg-hero-soft/20"
            : "border-villain/40 hover:border-villain/80 hover:bg-villain-soft/20"
        )}
      >
        <div
          className={cn(
            "flex size-20 items-center justify-center rounded-full border mb-4 shadow-inner",
            isHero ? "border-hero/50 bg-hero-soft text-hero" : "border-villain/50 bg-villain-soft text-villain"
          )}
        >
          <Icon className="size-10" />
        </div>
        <h3 className="font-display text-2xl text-ink">Select a {alignLabel}</h3>
        <p className="mt-2 max-w-[28ch] text-sm text-ink-muted">
          Choose a champion to fight in the name of {isHero ? "justice and the realm" : "shadow and conquest"}.
        </p>
        <Button
          variant="primary"
          size="lg"
          onClick={onOpenPicker}
          className="mt-6"
        >
          <Plus className="size-5 mr-1" />
          Choose {alignLabel}
        </Button>
      </div>
    );
  }

  const borderClass = isHero ? "border-hero/50" : "border-villain/50";

  return (
    <article
      aria-labelledby={`fighter-${alignment.toLowerCase()}-name`}
      className={cn(
        "relative flex flex-col rounded-card border bg-surface overflow-hidden shadow-lg",
        borderClass
      )}
    >
      {/* Top Banner / Actions */}
      <div className="flex items-center justify-between border-b border-line px-5 py-3 bg-surface-raised">
        <div className="flex items-center gap-2">
          <AlignmentBadge alignment={character.alignment} />
          <RarityBadge tier={character.rarity}>{character.rarity.toUpperCase()}</RarityBadge>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenPicker}
            aria-label={`Change ${alignLabel}`}
            className="flex items-center gap-1 text-xs text-ink-muted hover:text-ink px-2 py-1 rounded-control border border-line hover:border-line-strong transition-colors"
          >
            <RefreshCw className="size-3" />
            <span>Change</span>
          </button>
          <button
            type="button"
            onClick={onClear}
            aria-label={`Remove ${alignLabel}`}
            className="flex items-center gap-1 text-xs text-danger/80 hover:text-danger px-2 py-1 rounded-control border border-line hover:border-danger/40 transition-colors"
          >
            <Trash2 className="size-3" />
            <span>Remove</span>
          </button>
        </div>
      </div>

      {/* Main Identity */}
      <div className="p-5 flex items-start gap-4">
        <div className="size-24 shrink-0 overflow-hidden rounded-card border border-line">
          <CharacterCrest alignment={character.alignment} className="size-full" />
        </div>
        <div className="flex-1 min-w-0">
          <h3
            id={`fighter-${alignment.toLowerCase()}-name`}
            className="font-display text-2xl text-ink leading-tight truncate"
          >
            {character.name}
          </h3>
          {character.playerName && (
            <p className="text-sm text-ink-faint">Spun by {character.playerName}</p>
          )}
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xs uppercase tracking-wider text-ink-muted">Combat Score</span>
            <span className="font-display text-xl text-ink font-bold">{character.score}</span>
          </div>
        </div>
      </div>

      {/* Stats Breakdown */}
      <div className="px-5 py-4 border-t border-line bg-surface-raised/40">
        <h4 className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-3">Attributes</h4>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
          <StatBar label="Strength" value={character.stats.strength} />
          <StatBar label="Durability" value={character.stats.durability} />
          <StatBar label="Speed" value={character.stats.speed} />
          <StatBar label="Stamina" value={character.stats.stamina} />
          <StatBar label="Intelligence" value={character.stats.intelligence} />
          <StatBar label="Luck" value={character.stats.luck} />
        </dl>
      </div>

      {/* Traits Section */}
      <div className="px-5 py-4 border-t border-line">
        <h4 className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-2">Traits & Arsenal</h4>
        <dl className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <dt className="text-ink-faint">Power</dt>
            <dd className="font-semibold text-ink truncate">{character.traits.power.label}</dd>
          </div>
          <div>
            <dt className="text-ink-faint">Ability</dt>
            <dd className="font-semibold text-ink truncate">{character.traits.ability.label}</dd>
          </div>
          <div>
            <dt className="text-ink-faint">Weapon</dt>
            <dd className="font-semibold text-ink truncate">{character.traits.weapon.label}</dd>
          </div>
          <div>
            <dt className="text-ink-faint">Companion</dt>
            <dd className="font-semibold text-ink truncate">{character.traits.companion.label}</dd>
          </div>
        </dl>
      </div>
    </article>
  );
}
