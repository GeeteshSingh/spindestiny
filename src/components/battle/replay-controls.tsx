"use client";

import { Play, Pause, SkipBack, SkipForward, ChevronLeft, ChevronRight, Volume2, VolumeX, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export type PlaybackSpeed = "1x" | "2x" | "instant";

export function ReplayControls({
  currentStep,
  totalSteps,
  isPlaying,
  speed,
  muted = false,
  onPlayPause,
  onStepBack,
  onStepForward,
  onReset,
  onJumpToEnd,
  onSpeedChange,
  onSeek,
  onToggleMuted,
}: {
  currentStep: number;
  totalSteps: number;
  isPlaying: boolean;
  speed: PlaybackSpeed;
  muted?: boolean;
  onPlayPause: () => void;
  onStepBack: () => void;
  onStepForward: () => void;
  onReset: () => void;
  onJumpToEnd: () => void;
  onSpeedChange: (speed: PlaybackSpeed) => void;
  onSeek: (step: number) => void;
  onToggleMuted?: () => void;
}) {
  const atStart = currentStep === 0;
  const atEnd = currentStep === totalSteps;

  return (
    <div className="rounded-card border border-line bg-surface p-4 my-6 shadow-md" data-testid="replay-controls">
      {/* Timeline Scrubber */}
      <div className="flex items-center gap-4 mb-4">
        <label htmlFor="replay-scrubber" className="sr-only">
          Replay timeline scrubber
        </label>
        <span className="text-xs font-mono text-ink-muted tabular-nums w-14">
          Step {currentStep} / {totalSteps}
        </span>
        <input
          id="replay-scrubber"
          type="range"
          min={0}
          max={totalSteps}
          value={currentStep}
          onChange={(e) => onSeek(Number(e.target.value))}
          className="flex-1 accent-accent h-2 bg-surface-raised rounded-lg cursor-pointer"
        />
      </div>

      {/* Control Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          {/* Reset */}
          <button
            type="button"
            onClick={onReset}
            disabled={atStart}
            aria-label="Reset to start"
            className="p-2 rounded-control border border-line hover:border-line-strong hover:bg-surface-raised disabled:opacity-40 disabled:cursor-not-allowed text-ink transition-colors"
          >
            <SkipBack className="size-4" />
          </button>

          {/* Step Back */}
          <button
            type="button"
            onClick={onStepBack}
            disabled={atStart}
            aria-label="Previous event"
            className="p-2 rounded-control border border-line hover:border-line-strong hover:bg-surface-raised disabled:opacity-40 disabled:cursor-not-allowed text-ink transition-colors"
          >
            <ChevronLeft className="size-4" />
          </button>

          {/* Play / Pause */}
          <Button
            variant="primary"
            size="md"
            onClick={onPlayPause}
            aria-label={isPlaying ? "Pause replay" : "Play replay"}
            className="min-w-[110px]"
          >
            {isPlaying ? (
              <>
                <Pause className="size-4 mr-1.5" /> Pause
              </>
            ) : (
              <>
                <Play className="size-4 mr-1.5" /> {atEnd ? "Replay" : "Play"}
              </>
            )}
          </Button>

          {/* Step Forward */}
          <button
            type="button"
            onClick={onStepForward}
            disabled={atEnd}
            aria-label="Next event"
            className="p-2 rounded-control border border-line hover:border-line-strong hover:bg-surface-raised disabled:opacity-40 disabled:cursor-not-allowed text-ink transition-colors"
          >
            <ChevronRight className="size-4" />
          </button>

          {/* Jump to End */}
          <button
            type="button"
            onClick={onJumpToEnd}
            disabled={atEnd}
            aria-label="Jump to outcome"
            className="p-2 rounded-control border border-line hover:border-line-strong hover:bg-surface-raised disabled:opacity-40 disabled:cursor-not-allowed text-ink transition-colors"
          >
            <SkipForward className="size-4" />
          </button>
        </div>

        {/* Speed Selector and Sound Toggle */}
        <div className="flex items-center gap-3">
          {/* Sound Toggle Button */}
          {onToggleMuted && (
            <button
              type="button"
              onClick={onToggleMuted}
              aria-label={muted ? "Unmute battle sound effects" : "Mute battle sound effects"}
              data-testid="battle-sound-toggle"
              className={cn(
                "p-2 rounded-control border transition-colors",
                muted
                  ? "border-line text-ink-faint hover:text-ink hover:border-line-strong"
                  : "border-accent/40 bg-accent/10 text-accent hover:border-accent"
              )}
            >
              {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </button>
          )}

          {/* Speed Selector */}
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-ink-muted mr-1">Speed:</span>
            {(["1x", "2x", "instant"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onSpeedChange(s)}
                className={cn(
                  "px-2.5 py-1 rounded-control border text-xs font-bold transition-colors",
                  speed === s
                    ? "border-accent bg-accent/20 text-accent"
                    : "border-line text-ink-muted hover:border-line-strong hover:text-ink hover:bg-surface-raised"
                )}
              >
                {s === "instant" ? (
                  <span className="flex items-center gap-1">
                    <Zap className="size-3" /> Max
                  </span>
                ) : (
                  s
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
