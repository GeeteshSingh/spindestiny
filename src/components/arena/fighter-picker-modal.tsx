"use client";

import { useEffect, useState, useId } from "react";
import { X, Search, ChevronRight, Loader2 } from "lucide-react";
import type { PublicCharacter } from "@/lib/characters/public-view";
import { defaultBattleApi, type BattleApi } from "@/lib/client/battle-api";
import { AlignmentBadge, RarityBadge } from "@/components/ui/badge";
import { CharacterCrest } from "@/components/character/character-crest";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export function FighterPickerModal({
  isOpen,
  alignment,
  selectedId,
  otherFighterId,
  onSelect,
  onClose,
  api = defaultBattleApi,
}: {
  isOpen: boolean;
  alignment: "HERO" | "VILLAIN";
  selectedId?: string;
  otherFighterId?: string;
  onSelect: (character: PublicCharacter) => void;
  onClose: () => void;
  api?: BattleApi;
}) {
  const [characters, setCharacters] = useState<PublicCharacter[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setCharacters([]);
    setNextCursor(null);

    api.listEligibleCharacters(alignment, undefined, 12).then((res) => {
      if (cancelled) return;
      setLoading(false);
      if (res.ok) {
        setCharacters(res.data.characters);
        setNextCursor(res.data.nextCursor);
      } else {
        setError(res.error.message ?? "Failed to load eligible fighters.");
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isOpen, alignment, api]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    const res = await api.listEligibleCharacters(alignment, nextCursor, 12);
    setLoadingMore(false);
    if (res.ok) {
      setCharacters((prev) => [...prev, ...res.data.characters]);
      setNextCursor(res.data.nextCursor);
    }
  };

  const filtered = characters.filter((c) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      (c.playerName && c.playerName.toLowerCase().includes(q))
    );
  });

  const isHero = alignment === "HERO";
  const alignLabel = isHero ? "Hero" : "Villain";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-night/80 backdrop-blur-sm"
    >
      <div className="relative flex flex-col w-full max-w-3xl max-h-[90vh] rounded-card border border-line-strong bg-surface shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <div>
            <h2 id={titleId} className="font-display text-2xl text-ink">
              Choose a {alignLabel}
            </h2>
            <p className="text-sm text-ink-muted">
              Select an eligible public {alignLabel.toLowerCase()} to enter the arena.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-control p-2 text-ink-muted transition-colors hover:bg-surface-raised hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Search */}
        <div className="border-b border-line px-6 py-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-ink-faint" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${alignLabel.toLowerCase()}s by name...`}
              className="w-full rounded-control border border-line bg-surface-raised py-2 pl-9 pr-4 text-sm text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-center text-ink-muted" data-testid="picker-loading">
              <Loader2 className="size-8 animate-spin text-accent mb-3" />
              <p>Consulting the archives for {alignLabel.toLowerCase()}s...</p>
            </div>
          ) : error ? (
            <div className="rounded-control border border-danger/40 bg-surface-raised p-4 text-center text-danger">
              <p>{error}</p>
              <Button variant="secondary" size="md" className="mt-3" onClick={() => onClose()}>
                Close
              </Button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center text-ink-muted" data-testid="picker-empty">
              <p>No eligible {alignLabel.toLowerCase()}s match your query.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" role="list">
              {filtered.map((character) => {
                const isCurrent = character.id === selectedId;
                const isConflict = character.id === otherFighterId;
                return (
                  <div
                    key={character.id}
                    role="listitem"
                    className={cn(
                      "flex flex-col justify-between rounded-card border bg-surface-raised p-4 transition-colors",
                      isCurrent
                        ? "border-accent ring-1 ring-accent"
                        : isHero
                        ? "border-hero/30 hover:border-hero"
                        : "border-villain/30 hover:border-villain",
                      isConflict && "opacity-50"
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <div className="size-14 shrink-0 overflow-hidden rounded-control border border-line">
                        <CharacterCrest alignment={character.alignment} className="size-full" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <AlignmentBadge alignment={character.alignment} />
                          <RarityBadge tier={character.rarity}>
                            {character.rarity.toUpperCase()}
                          </RarityBadge>
                        </div>
                        <h3 className="mt-1 font-display text-lg text-ink truncate">
                          {character.name}
                        </h3>
                        {character.playerName && (
                          <p className="text-xs text-ink-faint truncate">
                            By {character.playerName}
                          </p>
                        )}
                        <p className="text-xs text-ink-muted mt-1 font-bold">
                          Score: <span className="text-ink">{character.score}</span>
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-line flex items-center justify-between">
                      <span className="text-xs text-ink-faint">
                        STR {character.stats.strength} | DUR {character.stats.durability} | SPD {character.stats.speed}
                      </span>
                      <Button
                        variant={isCurrent ? "secondary" : "primary"}
                        size="md"
                        disabled={isConflict}
                        onClick={() => {
                          onSelect(character);
                          onClose();
                        }}
                      >
                        {isCurrent ? "Selected" : isConflict ? "Opponent" : "Select"}
                        <ChevronRight className="size-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {nextCursor && !loading && (
            <div className="mt-6 flex justify-center">
              <Button
                variant="secondary"
                size="md"
                disabled={loadingMore}
                onClick={loadMore}
                className="w-full sm:w-auto"
              >
                {loadingMore ? (
                  <>
                    <Loader2 className="size-4 animate-spin mr-2" />
                    Loading more...
                  </>
                ) : (
                  "Load More Fighters"
                )}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
