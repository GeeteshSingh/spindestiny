"use client";

import { Shield, Swords, Trophy, Clock } from "lucide-react";
import type { BattleEvent } from "@/lib/battles/domain";
import type { PublicBattleParticipant } from "@/lib/battles/repository";
import { cn } from "@/lib/cn";

export function RoundLogEntry({
  event,
  hero,
  villain,
  isCurrent,
}: {
  event: BattleEvent;
  hero: PublicBattleParticipant;
  villain: PublicBattleParticipant;
  isCurrent: boolean;
}) {
  const getName = (side: "HERO" | "VILLAIN") =>
    side === "HERO" ? hero.snapshot.name : villain.snapshot.name;

  let icon = <Clock className="size-4 text-ink-muted" />;
  let content = null;

  switch (event.type) {
    case "ROUND_STARTED": {
      const [first, second] = event.payload.order;
      icon = <Clock className="size-4 text-ink" />;
      content = (
        <div>
          <span className="font-bold text-ink">Round {event.round} Began</span>
          <p className="text-xs text-ink-muted mt-0.5">
            Turn order: <span className={first === "HERO" ? "text-hero" : "text-villain"}>{getName(first)}</span> acts first, then{" "}
            <span className={second === "HERO" ? "text-hero" : "text-villain"}>{getName(second)}</span>.
          </p>
        </div>
      );
      break;
    }

    case "ATTACK_RESOLVED": {
      const { actorSide, targetSide, hpLost, hpAfter, guardConsumed } = event.payload;
      const isHeroActor = actorSide === "HERO";
      icon = <Swords className={cn("size-4", isHeroActor ? "text-hero" : "text-villain")} />;
      content = (
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className={cn("font-bold", isHeroActor ? "text-hero" : "text-villain")}>
              {getName(actorSide)}
            </span>
            <span className="text-ink-muted text-xs">attacks</span>
            <span className={cn("font-bold", !isHeroActor ? "text-hero" : "text-villain")}>
              {getName(targetSide)}
            </span>
            <span className="font-mono text-xs font-bold text-danger bg-danger/10 px-1.5 py-0.5 rounded-control">
              -{hpLost} HP
            </span>
            {guardConsumed && (
              <span className="text-[11px] font-bold text-accent bg-surface-raised border border-line px-1.5 py-0.5 rounded-control flex items-center gap-1">
                <Shield className="size-3" /> Guard Broken
              </span>
            )}
          </div>
          <p className="text-xs text-ink-faint mt-0.5">
            {getName(targetSide)} has <span className="font-mono text-ink">{hpAfter} HP</span> remaining.
          </p>
        </div>
      );
      break;
    }

    case "GUARD_APPLIED": {
      const { actorSide } = event.payload;
      const isHeroActor = actorSide === "HERO";
      icon = <Shield className={cn("size-4", isHeroActor ? "text-hero" : "text-villain")} />;
      content = (
        <div>
          <span className={cn("font-bold", isHeroActor ? "text-hero" : "text-villain")}>
            {getName(actorSide)}
          </span>{" "}
          <span className="text-ink-muted">enters a defensive guard stance.</span>
          <p className="text-xs text-ink-faint mt-0.5">
            Incoming damage from the next strike will be absorbed by 50%.
          </p>
        </div>
      );
      break;
    }

    case "BATTLE_ENDED": {
      const { winnerSide, victoryReason } = event.payload;
            icon = <Trophy className="size-4 text-gold" />;

      const reasonLabels: Record<string, string> = {
        KO: "by Knockout",
        HP_RATIO: "by Superior Health Ratio (Timeout)",
        DURABILITY_TIE: "by Durability Tie-Break",
        STRENGTH_TIE: "by Strength Tie-Break",
        SPEED_TIE: "by Speed Tie-Break",
        SIDE_TIE: "by Hero Bias Rule (Deadlock)",
      };

      content = (
        <div>
          <span className="font-display text-base font-bold text-gold">
            Victory for {getName(winnerSide)}!
          </span>
          <p className="text-xs text-ink-muted mt-0.5">
            Duel concluded {reasonLabels[victoryReason] ?? victoryReason}.
          </p>
        </div>
      );
      break;
    }
  }

  return (
    <div
      aria-current={isCurrent ? "step" : undefined}
      className={cn(
        "flex items-start gap-3 p-3 rounded-card border transition-all duration-200 text-sm",
        isCurrent
          ? "border-accent/80 bg-surface-raised ring-1 ring-accent/60"
          : "border-line/70 bg-surface/50 opacity-80 hover:opacity-100"
      )}
    >
      <div className="mt-0.5 shrink-0 rounded-control border border-line bg-surface p-1.5 shadow-sm">
        {icon}
      </div>
      <div className="flex-1 min-w-0">{content}</div>
      <span className="text-[11px] font-mono text-ink-faint tabular-nums shrink-0">
        #{event.sequence}
      </span>
    </div>
  );
}
