"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import type { PublicBattleView } from "@/lib/battles/repository";
import type { BattleEvent, Side } from "@/lib/battles/domain";
import { DuelHud } from "./duel-hud";
import { ReplayControls, type PlaybackSpeed } from "./replay-controls";
import { BattleEventFeed } from "./battle-event-feed";
import { BattleOutcomeBanner } from "./battle-outcome-banner";
import { BattleNarrativeBox } from "./battle-narrative-box";
import { useBattleSound } from "./use-battle-sound";

export function BattleReplayView({ battle }: { battle: PublicBattleView }) {
  const [currentStep, setCurrentStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>("1x");
  const { sound, muted, toggleMuted } = useBattleSound();

  const totalSteps = battle.events.length;
  const typedEvents = battle.events as BattleEvent[];

  // Deterministically compute state at currentStep
  const currentState = useMemo(() => {
    let heroHP = battle.participants.hero.startingHealth;
    let villainHP = battle.participants.villain.startingHealth;
    let heroGuard = false;
    let villainGuard = false;
    let heroGuardBroken = false;
    let villainGuardBroken = false;
    let currentRound = 1;
    let lastActionText = "";
    let activeSide: Side | null = null;
    let eventImpact: "hit" | "blocked" | "guard" | null = null;

    const activeEvents = typedEvents.slice(0, currentStep);

    for (let i = 0; i < activeEvents.length; i++) {
      const event = activeEvents[i]!;
      currentRound = event.round;
      heroGuardBroken = false;
      villainGuardBroken = false;

      switch (event.type) {
        case "ROUND_STARTED": {
          lastActionText = `Round ${event.round} begins!`;
          activeSide = null;
          eventImpact = null;
          break;
        }
        case "ATTACK_RESOLVED": {
          const { actorSide, targetSide, hpAfter, guardConsumed, hpLost } = event.payload;
          activeSide = actorSide;
          eventImpact = guardConsumed ? "blocked" : "hit";

          if (targetSide === "HERO") {
            heroHP = hpAfter;
            if (guardConsumed) {
              heroGuard = false;
              heroGuardBroken = true;
            }
          } else {
            villainHP = hpAfter;
            if (guardConsumed) {
              villainGuard = false;
              villainGuardBroken = true;
            }
          }
          const actorName =
            actorSide === "HERO"
              ? battle.participants.hero.snapshot.name
              : battle.participants.villain.snapshot.name;
          lastActionText = guardConsumed
            ? `${actorName}'s strike was deflected by Guard! (-0 HP)`
            : `${actorName} strikes for -${hpLost} HP!`;
          break;
        }
        case "GUARD_APPLIED": {
          const { actorSide } = event.payload;
          activeSide = actorSide;
          eventImpact = "guard";

          if (actorSide === "HERO") {
            heroGuard = true;
          } else {
            villainGuard = true;
          }
          const actorName =
            actorSide === "HERO"
              ? battle.participants.hero.snapshot.name
              : battle.participants.villain.snapshot.name;
          lastActionText = `${actorName} raises shield and enters Guard!`;
          break;
        }
        case "BATTLE_ENDED": {
          activeSide = event.payload.winnerSide;
          eventImpact = null;
          const winnerName =
            event.payload.winnerSide === "HERO"
              ? battle.participants.hero.snapshot.name
              : battle.participants.villain.snapshot.name;
          lastActionText = `Duel won by ${winnerName} via ${event.payload.victoryReason}!`;
          break;
        }
      }
    }

    const isEnded = currentStep === totalSteps;

    return {
      heroHP,
      villainHP,
      heroGuard,
      villainGuard,
      heroGuardBroken,
      villainGuardBroken,
      currentRound,
      lastActionText,
      activeSide,
      eventImpact,
      isEnded,
    };
  }, [battle, currentStep, totalSteps, typedEvents]);

  // Audio triggering: track previous step to ensure sounds play ONLY on forward advancement
  const prevStepRef = useRef(currentStep);

  useEffect(() => {
    const prev = prevStepRef.current;
    prevStepRef.current = currentStep;

    // Only fire audio when moving forward to a new step
    if (currentStep > prev && currentStep > 0 && currentStep <= totalSteps) {
      const currentEvent = typedEvents[currentStep - 1];
      if (!currentEvent) return;

      switch (currentEvent.type) {
        case "ATTACK_RESOLVED": {
          const { guardConsumed } = currentEvent.payload;
          sound?.playAttackImpact(guardConsumed ? "blocked" : "hit");
          break;
        }
        case "GUARD_APPLIED": {
          sound?.playBlock();
          break;
        }
        case "BATTLE_ENDED": {
          sound?.playVictory();
          break;
        }
      }
    }
  }, [currentStep, totalSteps, typedEvents, sound]);

  // Stepping handlers
  const handleStepForward = useCallback(() => {
    sound?.unlock();
    setCurrentStep((prev) => Math.min(prev + 1, totalSteps));
  }, [totalSteps, sound]);

  const handleStepBack = useCallback(() => {
    sound?.stopAll();
    setCurrentStep((prev) => Math.max(prev - 1, 0));
  }, [sound]);

  const handleReset = useCallback(() => {
    sound?.stopAll();
    setIsPlaying(false);
    setCurrentStep(0);
  }, [sound]);

  const handleJumpToEnd = useCallback(() => {
    sound?.unlock();
    setIsPlaying(false);
    setCurrentStep(totalSteps);
  }, [totalSteps, sound]);

  const handlePlayPause = useCallback(() => {
    sound?.unlock();
    if (currentStep >= totalSteps) {
      setCurrentStep(0);
      setIsPlaying(true);
    } else {
      setIsPlaying((prev) => {
        if (prev) sound?.stopAll();
        return !prev;
      });
    }
  }, [currentStep, totalSteps, sound]);

  const handleSeek = useCallback(
    (step: number) => {
      sound?.stopAll();
      setCurrentStep(step);
    },
    [sound]
  );

  // Timer for auto-play
  useEffect(() => {
    if (!isPlaying) return;

    if (currentStep >= totalSteps) {
      setIsPlaying(false);
      return;
    }

    const intervalMs = speed === "1x" ? 1200 : speed === "2x" ? 600 : 150;
    const timer = setTimeout(() => {
      setCurrentStep((prev) => {
        const next = prev + 1;
        if (next >= totalSteps) setIsPlaying(false);
        return next;
      });
    }, intervalMs);

    return () => clearTimeout(timer);
  }, [isPlaying, currentStep, totalSteps, speed]);

  // Keyboard navigation
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowRight") handleStepForward();
      if (e.key === "ArrowLeft") handleStepBack();
      if (e.key === " ") {
        e.preventDefault();
        handlePlayPause();
      }
      if (e.key === "m" || e.key === "M") {
        toggleMuted();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [handleStepForward, handleStepBack, handlePlayPause, toggleMuted]);

  const winnerParticipant =
    battle.winner.side === "HERO" ? battle.participants.hero : battle.participants.villain;

  return (
    <div className="w-full max-w-5xl mx-auto py-6 space-y-6">
      {/* Heads-up Display */}
      <DuelHud
        hero={battle.participants.hero}
        villain={battle.participants.villain}
        heroHP={currentState.heroHP}
        villainHP={currentState.villainHP}
        heroGuard={currentState.heroGuard}
        villainGuard={currentState.villainGuard}
        heroGuardBroken={currentState.heroGuardBroken}
        villainGuardBroken={currentState.villainGuardBroken}
        currentRound={currentState.currentRound}
        isEnded={currentState.isEnded}
        winnerSide={battle.winner.side}
        lastActionText={currentState.lastActionText}
        activeSide={currentState.activeSide}
        eventImpact={currentState.eventImpact}
      />

      {/* Playback Controls */}
      <ReplayControls
        currentStep={currentStep}
        totalSteps={totalSteps}
        isPlaying={isPlaying}
        speed={speed}
        muted={muted}
        onPlayPause={handlePlayPause}
        onStepBack={handleStepBack}
        onStepForward={handleStepForward}
        onReset={handleReset}
        onJumpToEnd={handleJumpToEnd}
        onSpeedChange={setSpeed}
        onSeek={handleSeek}
        onToggleMuted={toggleMuted}
      />

      {/* Outcome Banner (shown when replay reaches the climax) */}
      {currentState.isEnded && (
        <BattleOutcomeBanner
          winner={winnerParticipant}
          winnerSide={battle.winner.side}
          victoryReason={battle.winner.victoryReason}
          roundCount={battle.roundCount}
          shareUrl={battle.shareUrl}
        />
      )}

      {/* Round & Action Feed */}
      <BattleEventFeed
        events={typedEvents}
        currentStep={currentStep}
        hero={battle.participants.hero}
        villain={battle.participants.villain}
      />

      {/* Narrative Container */}
      <BattleNarrativeBox
        narrative={battle.narrative}
        rulesVersion={battle.rulesVersion}
        roundCount={battle.roundCount}
        eventCount={battle.eventCount}
      />
    </div>
  );
}
