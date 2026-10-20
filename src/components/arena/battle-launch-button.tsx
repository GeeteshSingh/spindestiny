"use client";

import { Swords, Loader2, AlertCircle } from "lucide-react";
import type { PublicCharacter } from "@/lib/characters/public-view";
import { Button } from "@/components/ui/button";

export function BattleLaunchButton({
  hero,
  villain,
  isLaunching,
  error,
  onLaunch,
}: {
  hero: PublicCharacter | null;
  villain: PublicCharacter | null;
  isLaunching: boolean;
  error: string | null;
  onLaunch: () => void;
}) {
  const ready = Boolean(hero && villain && !isLaunching);
  const selfConflict = Boolean(hero && villain && hero.id === villain.id);

  return (
    <div className="flex flex-col items-center justify-center space-y-4 my-8">
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-control border border-danger/50 bg-surface-raised px-4 py-3 text-sm text-danger max-w-lg"
        >
          <AlertCircle className="size-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {selfConflict && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-control border border-danger/50 bg-surface-raised px-4 py-3 text-sm text-danger max-w-lg"
        >
          <AlertCircle className="size-5 shrink-0" />
          <span>A champion cannot duel themselves. Please pick distinct fighters.</span>
        </div>
      )}

      <div className="text-center">
        <Button
          variant="primary"
          size="lg"
          disabled={!ready || selfConflict}
          onClick={onLaunch}
          className="min-w-[260px] text-lg font-bold shadow-xl transition-transform active:scale-95"
        >
          {isLaunching ? (
            <>
              <Loader2 className="size-5 animate-spin mr-2" />
              Simulating Combat...
            </>
          ) : (
            <>
              <Swords className="size-5 mr-2" />
              Engage in Battle
            </>
          )}
        </Button>
        {!hero || !villain ? (
          <p className="mt-2 text-xs text-ink-faint">
            Select both a Hero and a Villain to enter combat.
          </p>
        ) : (
          <p className="mt-2 text-xs text-ink-muted">
            The server combat engine simulates an authoritative, deterministic duel.
          </p>
        )}
      </div>
    </div>
  );
}
