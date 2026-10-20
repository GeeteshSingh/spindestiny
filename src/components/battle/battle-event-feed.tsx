"use client";

import { useEffect, useRef } from "react";
import type { BattleEvent } from "@/lib/battles/domain";
import type { PublicBattleParticipant } from "@/lib/battles/repository";
import { RoundLogEntry } from "./round-log-entry";

export function BattleEventFeed({
  events,
  currentStep,
  hero,
  villain,
}: {
  events: BattleEvent[];
  currentStep: number;
  hero: PublicBattleParticipant;
  villain: PublicBattleParticipant;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const activeEvent = currentStep > 0 ? events[currentStep - 1] : null;

  // Auto-scroll to active event
  useEffect(() => {
    if (!containerRef.current) return;
    const currentElem = containerRef.current.querySelector('[aria-current="step"]');
    if (currentElem && typeof currentElem.scrollIntoView === "function") {
      currentElem.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [currentStep]);

  return (
    <div className="rounded-card border border-line bg-surface p-4 my-6">
      <div className="flex items-center justify-between border-b border-line pb-3 mb-3">
        <h3 className="font-display text-lg text-ink">Chronicle of Actions</h3>
        <span className="text-xs text-ink-muted">
          Showing {Math.min(currentStep, events.length)} of {events.length} events
        </span>
      </div>

      {/* Screen reader live announcements */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {activeEvent
          ? `Step ${currentStep}: ${activeEvent.type} in round ${activeEvent.round}`
          : "Battle not yet started."}
      </div>

      <div
        ref={containerRef}
        tabIndex={0}
        aria-label="Battle events list"
        className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1 focus-visible:outline-accent"
      >
        {currentStep === 0 ? (
          <div className="p-8 text-center text-ink-muted">
            <p className="font-display text-base text-ink">The Champions Take Their Stance</p>
            <p className="text-xs text-ink-faint mt-1">
              Press Play or Step Forward to witness the duel unfold.
            </p>
          </div>
        ) : (
          events.slice(0, currentStep).map((event, idx) => (
            <RoundLogEntry
              key={event.sequence}
              event={event}
              hero={hero}
              villain={villain}
              isCurrent={idx === currentStep - 1}
            />
          ))
        )}
      </div>
    </div>
  );
}
