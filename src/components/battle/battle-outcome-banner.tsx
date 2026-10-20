"use client";

import { useState } from "react";
import Link from "next/link";
import { Trophy, Share2, Check, RotateCcw } from "lucide-react";
import type { PublicBattleParticipant } from "@/lib/battles/repository";
import type { Side, VictoryReason } from "@/lib/battles/domain";
import { CharacterCrest } from "@/components/character/character-crest";
import { Button, buttonClasses } from "@/components/ui/button";

export function BattleOutcomeBanner({
  winner,
  winnerSide,
  victoryReason,
  roundCount,
  shareUrl,
}: {
  winner: PublicBattleParticipant;
  winnerSide: Side;
  victoryReason: VictoryReason;
  roundCount: number;
  shareUrl: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const fullUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}${shareUrl}`
        : shareUrl;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback
    }
  };

  const reasonDescriptions: Record<VictoryReason, string> = {
    KO: "Achieved through decisive knockout in the field of battle.",
    HP_RATIO: `Concluded at Round ${roundCount} cap by superior remaining health ratio.`,
    DURABILITY_TIE: "Resolved at deadline by superior Durability attribute.",
    STRENGTH_TIE: "Resolved at deadline by superior Strength attribute.",
    SPEED_TIE: "Resolved at deadline by superior Speed attribute.",
    SIDE_TIE: "Resolved by canonical Hero precedence rule under total deadlock.",
  };

  return (
    <div className="rounded-card border border-gold/50 bg-gold-soft/20 p-6 my-6 text-center shadow-2xl animate-reveal-pop">
      <div className="flex flex-col items-center justify-center">
        <div className="size-20 rounded-full border border-gold bg-gold-soft p-1 mb-3 shadow-lg flex items-center justify-center">
          <CharacterCrest
            alignment={winnerSide === "HERO" ? "hero" : "villain"}
            className="size-16"
          />
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-gold/60 bg-gold-soft text-gold text-xs font-bold uppercase tracking-widest mb-2">
          <Trophy className="size-3.5" /> Victorious Champion
        </div>

        <h3 className="font-display text-3xl text-ink font-bold">{winner.snapshot.name}</h3>
        {winner.snapshot.playerName && (
          <p className="text-sm text-ink-faint">Player: {winner.snapshot.playerName}</p>
        )}

        <p className="mt-2 text-sm text-ink-muted max-w-md">
          {reasonDescriptions[victoryReason] ?? victoryReason}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
          <Button
            variant="primary"
            size="md"
            onClick={handleCopy}
            className="min-w-[140px]"
          >
            {copied ? (
              <>
                <Check className="size-4 mr-1.5 text-on-accent" /> Copied Link
              </>
            ) : (
              <>
                <Share2 className="size-4 mr-1.5" /> Share Replay
              </>
            )}
          </Button>

          <Link href="/arena" className={buttonClasses({ variant: "secondary", size: "md" })}>
            <RotateCcw className="size-4 mr-1.5" /> New Battle
          </Link>
        </div>
      </div>
    </div>
  );
}
