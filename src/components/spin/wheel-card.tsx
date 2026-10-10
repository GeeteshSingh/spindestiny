"use client";

import type { Ref } from "react";
import { Button } from "@/components/ui/button";
import { wheelIcons } from "@/components/ui/wheel-icons";
import { cn } from "@/lib/cn";
import { reelItems, resultLabel } from "@/lib/client/reel";
import type { WheelUi } from "@/lib/client/spin-state";
import { Reel } from "./reel";

export type WheelPresentation = {
  id: string;
  label: string;
  description: string;
  kind: "alignment" | "stat" | "trait";
  /** Display labels of every option on a trait wheel (public, from the rules). */
  options: string[];
  /** Display labels of stat bands by id. */
  bandLabels: Record<string, string>;
  tierLabels: Record<string, string>;
};

const noop = () => {};

const statusText: Record<WheelUi["status"], string> = {
  idle: "Not spun",
  pending: "Spinning…",
  spinning: "Spinning…",
  revealed: "Revealed",
  failed: "Couldn't spin",
};

export function WheelCard({
  wheel,
  state,
  enabled = false,
  onSpin,
  onAnimationDone,
  buttonRef,
  readOnly = false,
  reaction,
}: {
  wheel: WheelPresentation;
  state: WheelUi;
  /** False until a session exists. */
  enabled?: boolean;
  onSpin?: () => void;
  onAnimationDone?: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
  /** Results log for the automated roulette: no button, no reel (the stage animates). */
  readOnly?: boolean;
  reaction?: string;
}) {
  const Icon = wheelIcons[wheel.id];
  const isStat = wheel.kind === "stat";
  const busy = state.status === "pending" || state.status === "spinning";
  const actionable = enabled && (state.status === "idle" || state.status === "failed");
  const name = wheel.label.toLowerCase();

  const buttonLabel =
    state.status === "failed"
      ? "Try again"
      : busy
        ? "Spinning…"
        : state.status === "revealed"
          ? "Revealed"
          : `Spin ${name}`;
  const accessibleName =
    state.status === "failed"
      ? `Retry ${name}`
      : busy
        ? `Spinning ${name}`
        : state.status === "revealed"
          ? `${wheel.label} revealed`
          : `Spin ${name}`;

  const result = state.status === "revealed" ? state.result : null;
  const detail =
    result?.kind === "stat"
      ? `${wheel.bandLabels[result.band] ?? result.band} band`
      : result?.kind === "trait"
        ? (wheel.tierLabels[result.tier] ?? result.tier)
        : null;

  return (
    <li
      data-wheel={wheel.id}
      data-status={state.status}
      className={cn(
        "flex flex-col gap-4 rounded-card border bg-surface p-5",
        isStat ? "border-hero/25" : "border-villain/25",
        state.status === "revealed" && (isStat ? "border-hero/60" : "border-villain/60")
      )}
    >
      <div className="flex items-center gap-3">
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-full",
            isStat ? "bg-hero-soft text-hero" : "bg-villain-soft text-villain"
          )}
        >
          {Icon ? (
            <Icon aria-hidden className={cn("size-5", busy && "motion-safe:animate-spin")} />
          ) : null}
        </span>
        <h3 className="min-w-0 font-bold text-ink [overflow-wrap:anywhere]">{wheel.label}</h3>
      </div>

      <div className="min-h-16 flex-1">
        {state.status === "spinning" && state.result && !readOnly ? (
          <Reel items={reelItems(state.result, wheel.options)} onDone={onAnimationDone ?? noop} />
        ) : result ? (
          <div data-testid="wheel-result">
            <p className="text-2xl font-bold text-ink tabular-nums [overflow-wrap:anywhere]">
              {resultLabel(result)}
            </p>
            {detail ? <p className="text-sm text-ink-muted">{detail}</p> : null}
            {reaction ? <p className="mt-2 text-sm text-ink">{reaction}</p> : null}
          </div>
        ) : (
          <p className="text-sm text-ink-muted">{wheel.description}</p>
        )}
        {state.status === "failed" && state.error ? (
          <p role="alert" className="mt-2 text-sm font-bold text-danger">
            {state.error}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <span className="text-ink-faint">{statusText[state.status]}</span>
        {readOnly ? null : (
          <Button
            ref={buttonRef}
            variant="secondary"
            disabled={!enabled}
            aria-disabled={enabled && !actionable ? true : undefined}
            aria-busy={busy || undefined}
            aria-label={accessibleName}
            onClick={() => actionable && onSpin?.()}
          >
            {buttonLabel}
          </Button>
        )}
      </div>
    </li>
  );
}
