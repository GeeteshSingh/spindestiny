"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { ANTIHERO_NARRATIVES } from "@/config/reactions";

/**
 * The Antihero's permanent choice (ADR-026). Shown only when the server reports the
 * choice is pending; both options are always available. Focus moves to the heading.
 */
export function AntiheroChoice({
  onChoose,
  busy,
}: {
  onChoose: (path: "save" | "destroy") => void;
  busy: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  return (
    <section
      aria-labelledby="choice-title"
      className="rounded-card border border-line-strong bg-surface p-6 sm:p-8"
      data-testid="antihero-choice"
    >
      <h2
        id="choice-title"
        ref={heading}
        tabIndex={-1}
        className="font-display text-3xl font-bold text-ink"
      >
        Your Antihero must choose
      </h2>
      <p className="mt-2 max-w-[60ch] text-ink-muted">
        This choice is permanent. It shapes the story, not the score: stats, rarity and rank stay
        the same.
      </p>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {(["save", "destroy"] as const).map((path) => (
          <div key={path} className="flex flex-col gap-3 rounded-card border border-line p-5">
            <p className="text-ink-muted">{ANTIHERO_NARRATIVES[path].text}</p>
            <Button
              variant={path === "save" ? "primary" : "secondary"}
              size="lg"
              className="mt-auto"
              onClick={() => onChoose(path)}
              aria-disabled={busy || undefined}
              aria-busy={busy || undefined}
            >
              {ANTIHERO_NARRATIVES[path].title}
            </Button>
          </div>
        ))}
      </div>
    </section>
  );
}
