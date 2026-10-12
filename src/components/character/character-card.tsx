import type { Ref } from "react";
import { cn } from "@/lib/cn";
import { AlignmentBadge, RarityBadge, type Alignment, type RarityTier } from "../ui/badge";
import { CharacterCrest } from "./character-crest";
import { StatBar } from "./stat-bar";

export type CharacterCardData = {
  name: string;
  /** The display name of the player who spun it (ADR-036); absent for older characters. */
  playerName?: string | null;
  alignment: Alignment;
  rarity: string;
  /** Server-assigned tier for styling; the text label is always shown. */
  rarityTier?: RarityTier;
  /** null when the card isn't a scored, generated character. */
  score: number | null;
  /** An Antihero's chosen path, e.g. "Chose to save mankind" (ADR-026). */
  path?: string;
  stats: { label: string; value: number }[];
  traits: { label: string; value: string }[];
};

export function CharacterCard({
  character,
  className,
  headingRef,
  headingLevel = "h2",
}: {
  character: CharacterCardData;
  className?: string;
  /** Lets a parent move focus to the name (e.g. when a character is completed). */
  headingRef?: Ref<HTMLHeadingElement>;
  /** h1 when the card is the page's subject (the public character page). */
  headingLevel?: "h1" | "h2";
}) {
  const Heading = headingLevel;
  const border = {
    hero: "border-hero/40",
    villain: "border-villain/40",
    antihero: "border-line-strong",
  }[character.alignment];
  return (
    <article
      aria-labelledby="character-name"
      className={cn("overflow-hidden rounded-card border bg-surface", border, className)}
    >
      <div className="grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="relative">
          <CharacterCrest
            alignment={character.alignment}
            className="aspect-square size-full md:h-full"
          />
        </div>
        <div className="p-6 sm:p-8">
          <div className="flex flex-wrap gap-2">
            <AlignmentBadge alignment={character.alignment} />
            <RarityBadge tier={character.rarityTier}>{character.rarity}</RarityBadge>
          </div>
          <Heading
            id="character-name"
            ref={headingRef}
            tabIndex={headingRef ? -1 : undefined}
            className="mt-4 font-display text-4xl leading-tight font-bold text-ink sm:text-5xl"
          >
            {character.name}
          </Heading>
          {character.playerName ? (
            <p className="mt-1 text-ink-muted" data-testid="player-name">
              Spun by <span className="font-bold text-ink">{character.playerName}</span>
            </p>
          ) : null}
          {character.path ? (
            <p className="mt-2 font-bold text-ink" data-testid="antihero-path">
              {character.path}
            </p>
          ) : null}
          <p className="mt-1 text-ink-muted">
            {character.score === null ? (
              "Not scored"
            ) : (
              <>
                Score <span className="font-bold text-ink tabular-nums">{character.score}</span>
              </>
            )}
          </p>

          <h3 className="sr-only">Stats</h3>
          <dl className="mt-6 grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {character.stats.map((stat) => (
              <StatBar key={stat.label} label={stat.label} value={stat.value} />
            ))}
          </dl>

          <h3 className="sr-only">Traits</h3>
          <dl className="mt-6 grid gap-3 border-t border-line pt-6 sm:grid-cols-2">
            {character.traits.map((trait) => (
              <div key={trait.label}>
                <dt className="text-sm text-ink-faint">{trait.label}</dt>
                <dd className="font-bold text-ink">{trait.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </article>
  );
}
