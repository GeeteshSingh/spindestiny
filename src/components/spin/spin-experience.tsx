"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CharacterCard } from "@/components/character/character-card";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { DestinyWheel } from "@/components/ui/destiny-wheel";
import { Notice } from "@/components/ui/notice";
import { toCharacterCardData } from "@/lib/client/character-card-data";
import { resultLabel } from "@/lib/client/reel";
import { canonicalCharacterUrl } from "@/lib/client/share";
import { createSpinApi, type SpinApi, type WheelId } from "@/lib/client/spin-api";
import {
  WHEEL_IDS,
  canRevealAll,
  revealedCount,
  showCharacter,
  type SpinState,
} from "@/lib/client/spin-state";
import { withArticle } from "@/lib/format";
import { ShareButton } from "./share-button";
import { useSpinSession } from "./use-spin-session";
import { WheelCard, type WheelPresentation } from "./wheel-card";

/** What changed between two states, in words, for the screen-reader live region. */
function describeChanges(prev: SpinState, next: SpinState, labels: Map<string, string>): string {
  const parts: string[] = [];
  for (const id of WHEEL_IDS) {
    const before = prev.wheels[id].status;
    const after = next.wheels[id];
    const label = labels.get(id) ?? id;
    if (before !== "pending" && after.status === "pending") parts.push(`Spinning ${label}…`);
    if (
      (before === "pending" || before === "spinning") &&
      after.status === "revealed" &&
      after.result
    ) {
      parts.push(`${label}: ${resultLabel(after.result)}.`);
    }
  }
  if (!showCharacter(prev) && showCharacter(next) && next.character) {
    const c = next.character;
    parts.push(`Character complete: ${c.name}. ${c.rarity}, score ${c.score}.`);
  }
  return parts.join(" ");
}

export function SpinExperience({
  wheels,
  api,
  reducedMotion,
  hasSessionCookie,
}: {
  wheels: WheelPresentation[];
  /** Injected in tests; production uses the real API. */
  api?: SpinApi;
  /** Injected in tests; production reads prefers-reduced-motion. */
  reducedMotion?: () => boolean;
  /** Whether the request carried an sd_session cookie (its value stays HttpOnly). */
  hasSessionCookie?: boolean;
}) {
  const client = useMemo(() => api ?? createSpinApi(), [api]);
  const { state, start, reveal, revealAll, animationFinished, reload } = useSpinSession(client, {
    reducedMotion,
    hasSessionCookie,
  });
  const labels = useMemo(() => new Map(wheels.map((w) => [w.id, w.label])), [wheels]);

  const [announcement, setAnnouncement] = useState("");
  const previous = useRef(state);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const characterHeading = useRef<HTMLHeadingElement>(null);
  const focusFirstWheel = useRef(false);

  const complete = showCharacter(state);
  const active = state.phase === "active";

  useEffect(() => {
    const prev = previous.current;
    previous.current = state;
    const message = describeChanges(prev, state, labels);
    if (message) setAnnouncement(message);
    if (!showCharacter(prev) && showCharacter(state)) characterHeading.current?.focus();
    if (focusFirstWheel.current && state.phase === "active") {
      focusFirstWheel.current = false;
      const first = WHEEL_IDS.find((id) => state.wheels[id].status === "idle");
      if (first) buttons.current.get(first)?.focus();
    }
  }, [state, labels]);

  async function onStart() {
    if (await start()) focusFirstWheel.current = true;
  }

  const shareUrl = (() => {
    if (!state.character || typeof window === "undefined") return null;
    try {
      return canonicalCharacterUrl(
        state.character.id,
        window.location.origin,
        process.env.NEXT_PUBLIC_SITE_URL
      );
    } catch {
      return null; // malformed id from the server: hide sharing rather than crash
    }
  })();

  const starting = state.phase === "starting";
  const needsStart = state.phase === "no-session" || state.phase === "expired" || starting;

  return (
    <>
      <Container className="pb-8">
        {state.phase === "loading" ? (
          <Notice tone="info" title="Checking for a character in progress…" className="max-w-2xl" />
        ) : null}
        {state.phase === "load-error" ? (
          <Notice tone="unavailable" title="Couldn't load your session" className="max-w-2xl">
            <p>{state.notice?.message}</p>
            <Button className="mt-3" variant="secondary" onClick={() => void reload()}>
              Try again
            </Button>
          </Notice>
        ) : null}
        {state.notice && state.phase !== "load-error" ? (
          <div
            role={state.notice.tone === "error" ? "alert" : undefined}
            className="mb-4 max-w-2xl"
          >
            <Notice
              tone={state.notice.tone === "error" ? "unavailable" : "info"}
              title={state.notice.message}
            />
          </div>
        ) : null}
        {needsStart ? (
          <div className="flex max-w-2xl flex-col items-start gap-3">
            <p className="text-ink-muted">
              Your character is decided on our server the moment you start. Each wheel reveals one
              part of it, and you can come back to an unfinished character for 7 days.
            </p>
            <Button
              size="lg"
              onClick={() => void onStart()}
              aria-disabled={starting || undefined}
              aria-busy={starting || undefined}
            >
              {starting ? "Starting…" : "Start a new character"}
            </Button>
          </div>
        ) : null}
        {active && !complete ? (
          <p className="max-w-2xl text-ink-muted">
            Spin the wheels in any order. Your progress is saved, so you can leave and come back
            within 7 days.
          </p>
        ) : null}
      </Container>

      {complete && state.character ? (
        <Container className="pb-12">
          <section aria-labelledby="complete-title" data-testid="completed-character">
            <h2 id="complete-title" className="font-display text-3xl font-bold text-ink">
              Your character is complete
            </h2>
            <p className="mt-2 mb-6 max-w-[60ch] text-ink-muted">
              Every wheel has stopped. This character is now saved and can be shared.
            </p>
            <CharacterCard
              character={toCharacterCardData(state.character)}
              headingRef={characterHeading}
            />
            <div className="mt-6 grid gap-6 sm:grid-cols-[minmax(0,20rem)_auto] sm:items-start">
              {shareUrl ? (
                <ShareButton
                  url={shareUrl}
                  title={`${state.character.name} | SpinDestiny`}
                  text={`Meet ${state.character.name}, ${withArticle(`${state.character.rarity} ${state.character.alignment}`)} from SpinDestiny.`}
                />
              ) : null}
              <Button
                variant="secondary"
                onClick={() => void onStart()}
                aria-disabled={starting || undefined}
                aria-busy={starting || undefined}
              >
                {starting ? "Starting…" : "Create another character"}
              </Button>
            </div>
          </section>
        </Container>
      ) : null}

      <Container className="grid gap-10 lg:grid-cols-[1fr_22rem] lg:items-start">
        <section aria-labelledby="board-title">
          <h2 id="board-title" className="sr-only">
            Wheels
          </h2>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))] gap-3">
            {wheels.map((wheel) => {
              const id = wheel.id as WheelId;
              return (
                <WheelCard
                  key={id}
                  wheel={wheel}
                  state={state.wheels[id]}
                  enabled={active}
                  onSpin={() => void reveal(id)}
                  onAnimationDone={() => animationFinished(id)}
                  buttonRef={(el) => {
                    if (el) buttons.current.set(id, el);
                    else buttons.current.delete(id);
                  }}
                />
              );
            })}
          </ul>
        </section>

        <aside
          aria-labelledby="progress-title"
          className="rounded-card border border-line bg-night-deep p-6 lg:sticky lg:top-24"
        >
          <h2 id="progress-title" className="font-display text-2xl font-bold text-ink">
            Your progress
          </h2>
          <DestinyWheel drift={false} className="mx-auto mt-4 w-48 opacity-60" />
          <p className="mt-4 text-center text-ink-muted">
            <span className="font-bold text-ink tabular-nums">{revealedCount(state)}</span> of{" "}
            {WHEEL_IDS.length} wheels spun
          </p>
          <Button
            className="mt-6 w-full"
            size="lg"
            disabled={!active}
            aria-disabled={active && !canRevealAll(state) ? true : undefined}
            aria-busy={state.completing || undefined}
            onClick={() => canRevealAll(state) && void revealAll()}
          >
            {state.completing ? "Revealing…" : "Reveal all remaining"}
          </Button>
          <p className="mt-3 text-center text-sm text-ink-faint">
            Reveals every wheel you haven&apos;t spun yet, all at once.
          </p>
        </aside>
      </Container>

      <p role="status" aria-live="polite" className="sr-only" data-testid="announcer">
        {announcement}
      </p>
    </>
  );
}
