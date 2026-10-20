"use client";

import { Crown, Pause, Play, SkipForward, Skull, Swords, Volume2, VolumeX } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AdSlot } from "@/components/ads/ad-slot";
import { CharacterCard } from "@/components/character/character-card";
import { SupportSection } from "@/components/legal/support-section";
import type { Donation } from "@/lib/server/business";
import type { QrCode } from "@/lib/server/upi-qr";
import { Button, ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { Notice } from "@/components/ui/notice";
import { ANTIHERO_NARRATIVES, PATH_REACTIONS } from "@/config/reactions";
import type { Sound, SoundStyle } from "@/lib/client/audio";
import { toCharacterCardData } from "@/lib/client/character-card-data";
import { reactionsFor, type Reaction } from "@/lib/client/reactions";
import { resultLabel } from "@/lib/client/reel";
import { canonicalCharacterUrl } from "@/lib/client/share";
import { createSpinApi, type SpinApi, type WheelId, type WheelResult } from "@/lib/client/spin-api";
import {
  REVEAL_ORDER,
  WHEEL_IDS,
  nextWheel,
  revealedCount,
  showCharacter,
  showChoice,
  type SpinState,
} from "@/lib/client/spin-state";
import { withArticle } from "@/lib/format";
import {
  checkDisplayName,
  DISPLAY_NAME_MAX,
  DISPLAY_NAME_MESSAGES,
  PLAYER_NAME_STORAGE_KEY,
} from "@/lib/players/display-name";
import { AntiheroChoice } from "./antihero-choice";
import { RouletteStage, spinTicks } from "./roulette-stage";
import { ShareButton } from "./share-button";
import { useSound } from "./use-sound";
import { DEFAULT_TIMINGS, useSpinSession, type SequenceTimings } from "./use-spin-session";
import { WheelCard, type WheelPresentation } from "./wheel-card";

/** Reactions for every revealed wheel, in reveal order (deterministic, no repeats). */
function sequenceReactions(state: SpinState): Map<WheelId, Reaction> {
  const results = REVEAL_ORDER.map((id) => state.wheels[id])
    .filter((w) => w.status === "revealed" && w.result)
    .map((w) => w.result as WheelResult);
  return reactionsFor(results);
}

/** What changed between two states, in words, for the screen-reader live region. */
function describeChanges(
  prev: SpinState,
  next: SpinState,
  labels: Map<string, string>,
  reactions: Map<WheelId, Reaction>
): string {
  const parts: string[] = [];
  for (const id of REVEAL_ORDER) {
    const before = prev.wheels[id].status;
    const after = next.wheels[id];
    const label = labels.get(id) ?? id;
    if (before !== "pending" && after.status === "pending") parts.push(`Spinning ${label}…`);
    if (before !== "revealed" && after.status === "revealed" && after.result) {
      const reaction = reactions.get(id);
      parts.push(`${label}: ${resultLabel(after.result)}.${reaction ? ` ${reaction.text}` : ""}`);
    }
  }
  if (prev.sequence === "running" && next.sequence === "paused") parts.push("Paused.");
  if (!showChoice(prev) && showChoice(next))
    parts.push(
      `Antihero. Choose a path: ${ANTIHERO_NARRATIVES.save.title} or ${ANTIHERO_NARRATIVES.destroy.title}.`
    );
  if (!showCharacter(prev) && showCharacter(next) && next.character) {
    const c = next.character;
    const path = c.antiheroPath ? ` ${PATH_REACTIONS[c.antiheroPath]}` : "";
    parts.push(`Character complete: ${c.name}. ${c.rarity}, score ${c.score}.${path}`);
  }
  return parts.join(" ");
}

/** The wheel the stage shows: in flight, on display, or the most recent result. */
function stageWheel(state: SpinState): WheelId | null {
  const active = REVEAL_ORDER.find((id) => {
    const s = state.wheels[id].status;
    return s === "pending" || s === "spinning";
  });
  if (active) return active;
  if (state.dwell) return state.dwell;
  const revealed = REVEAL_ORDER.filter((id) => state.wheels[id].status === "revealed");
  return revealed.at(-1) ?? null;
}

export function SpinExperience({
  wheels,
  api,
  reducedMotion,
  hasSessionCookie,
  timings,
  soundFactory,
  support,
}: {
  wheels: WheelPresentation[];
  /** Injected in tests; production uses the real API. */
  api?: SpinApi;
  /** Injected in tests; production reads prefers-reduced-motion. */
  reducedMotion?: () => boolean;
  /** Whether the request carried an sd_session cookie (its value stays HttpOnly). */
  hasSessionCookie?: boolean;
  /** Injected in tests (short dwell times). */
  timings?: SequenceTimings;
  /** Injected in tests (fake audio). */
  soundFactory?: () => Sound;
  /** Optional voluntary UPI support, shown after a completed reveal (Phase 7). */
  support?: { donation: Donation; link: string; qr: QrCode } | null;
}) {
  const client = useMemo(() => api ?? createSpinApi(), [api]);
  const { state, run, pause, revealAll, chooseAntiheroPath, animationFinished, reload } =
    useSpinSession(client, { reducedMotion, hasSessionCookie, timings });
  const { sound, style, muted, setStyle, toggleMuted } = useSound(soundFactory);

  const labels = useMemo(() => new Map(wheels.map((w) => [w.id, w.label])), [wheels]);
  const byId = useMemo(() => new Map(wheels.map((w) => [w.id, w])), [wheels]);
  const ordered = useMemo(
    () => REVEAL_ORDER.map((id) => byId.get(id)).filter((w): w is WheelPresentation => !!w),
    [byId]
  );
  const reactions = useMemo(() => sequenceReactions(state), [state]);

  const [announcement, setAnnouncement] = useState("");
  const previous = useRef(state);
  const characterHeading = useRef<HTMLHeadingElement>(null);
  const pauseButton = useRef<HTMLButtonElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const [playerName, setPlayerName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);

  // Prefill the last name used on this device (a convenience; never required).
  useEffect(() => {
    try {
      setPlayerName(window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY) ?? "");
    } catch {
      // Storage blocked: the player just types it.
    }
  }, []);

  const complete = showCharacter(state);
  const choosing = showChoice(state);
  const running = state.sequence === "running";
  const starting = state.phase === "starting";
  const unfinished =
    state.phase === "active" && !complete && !choosing && nextWheel(state) !== null;
  const canContinue = unfinished && !running;
  const needsStart = state.phase === "no-session" || state.phase === "expired" || starting;

  // Announcements, sounds and focus follow state changes.
  useEffect(() => {
    const prev = previous.current;
    previous.current = state;
    const message = describeChanges(prev, state, labels, reactions);
    if (message) setAnnouncement(message);

    for (const id of REVEAL_ORDER) {
      const before = prev.wheels[id].status;
      const after = state.wheels[id].status;
      if (before !== "spinning" && after === "spinning")
        sound.spin(spinTicks(id), id === "alignment");
      if (before !== "revealed" && after === "revealed" && state.sequence !== "idle")
        sound.land(id === "alignment");
    }
    if (!showChoice(prev) && showChoice(state)) sound.choice();
    if (!showCharacter(prev) && showCharacter(state)) characterHeading.current?.focus();
  }, [state, labels, reactions, sound]);

  // Keep keyboard focus on the control that is now available.
  useEffect(() => {
    if (running) pauseButton.current?.focus();
  }, [running]);

  // Leaving the page silences anything still scheduled.
  useEffect(() => () => sound.stopAll(), [sound]);

  function onSkip() {
    if (skipBlocked) return;
    sound.stopAll(); // no ticks from the interrupted spin after the results appear
    void revealAll();
  }

  function onRun() {
    sound.unlock(); // inside the click: browsers only allow audio after a user gesture
    void run();
  }

  /** Starts a new character: the display name is required and checked first (ADR-036). */
  function onStart() {
    const check = checkDisplayName(playerName);
    if (!check.ok) {
      setNameError(DISPLAY_NAME_MESSAGES[check.problem]);
      nameInput.current?.focus();
      return;
    }
    setNameError(null);
    setPlayerName(check.name);
    try {
      window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, check.name);
    } catch {
      // Not remembered on this device; nothing else depends on it.
    }
    sound.unlock();
    void run(check.name);
  }

  function onChoose(path: "save" | "destroy") {
    sound.unlock();
    void chooseAntiheroPath(path);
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

  const current = stageWheel(state);
  const currentWheel = current ? (byId.get(current) ?? null) : null;
  // Skip works mid-spin too: the server serialises reveals and late responses are ignored.
  const skipBlocked = state.completing;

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

        <section
          aria-labelledby="roulette-title"
          className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start"
        >
          <h2 id="roulette-title" className="sr-only">
            Roulette
          </h2>
          <RouletteStage
            wheel={currentWheel}
            state={current ? state.wheels[current] : null}
            reaction={current ? (reactions.get(current) ?? null) : null}
            onAnimationDone={() => current && animationFinished(current)}
            finalBeatMs={(timings ?? DEFAULT_TIMINGS).finalBeatMs}
            idleText={
              needsStart
                ? "One spin decides everything: six stats, four traits and, last of all, your alignment."
                : canContinue && revealedCount(state) === 0
                  ? "Your character is ready. Continue to reveal it."
                  : ""
            }
          />

          <div className="flex flex-col gap-4 border-t border-line pt-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
            {needsStart ? (
              <form
                noValidate
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!starting) onStart();
                }}
              >
                <label htmlFor="player-name" className="text-sm font-bold text-ink">
                  Your display name
                </label>
                <input
                  ref={nameInput}
                  id="player-name"
                  name="playerName"
                  type="text"
                  autoComplete="nickname"
                  maxLength={DISPLAY_NAME_MAX}
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  aria-invalid={nameError ? true : undefined}
                  aria-describedby={
                    nameError ? "player-name-hint player-name-error" : "player-name-hint"
                  }
                  className="field"
                />
                <p id="player-name-hint" className="text-xs text-ink-muted">
                  Shown publicly with your character on its page and the leaderboards. Pick a
                  nickname, not your full real name.
                </p>
                {nameError ? (
                  <p id="player-name-error" role="alert" className="text-sm text-danger">
                    {nameError}
                  </p>
                ) : null}
                <Button
                  type="submit"
                  size="lg"
                  aria-disabled={starting || undefined}
                  aria-busy={starting || undefined}
                >
                  {starting ? "Starting…" : "Spin Your Destiny"}
                </Button>
              </form>
            ) : null}
            {canContinue ? (
              <Button size="lg" onClick={onRun}>
                <Play aria-hidden className="size-4" />
                Continue
              </Button>
            ) : null}
            {running && unfinished ? (
              <Button ref={pauseButton} size="lg" variant="secondary" onClick={pause}>
                <Pause aria-hidden className="size-4" />
                Pause
              </Button>
            ) : null}
            {unfinished ? (
              <Button
                variant="secondary"
                onClick={onSkip}
                aria-disabled={skipBlocked || undefined}
                aria-busy={state.completing || undefined}
              >
                <SkipForward aria-hidden className="size-4" />
                {state.completing ? "Revealing…" : "Skip to the end"}
              </Button>
            ) : null}

            <p className="text-center text-ink-muted">
              <span className="font-bold text-ink tabular-nums">{revealedCount(state)}</span> of{" "}
              {WHEEL_IDS.length} revealed
            </p>

            <fieldset className="border-t border-line pt-4">
              <legend className="sr-only">Sound</legend>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" aria-pressed={!muted} onClick={toggleMuted}>
                  {muted ? (
                    <VolumeX aria-hidden className="size-4" />
                  ) : (
                    <Volume2 aria-hidden className="size-4" />
                  )}
                  Sound
                </Button>
                {(["casino", "cinematic"] as SoundStyle[]).map((option) => (
                  <label
                    key={option}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control px-2 text-ink-muted has-[:checked]:text-ink"
                  >
                    <input
                      type="radio"
                      name="sound-style"
                      value={option}
                      checked={style === option}
                      onChange={() => setStyle(option)}
                      className="accent-accent"
                    />
                    {option === "casino" ? "Casino" : "Cinematic"}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        </section>
      </Container>

      {choosing ? (
        <Container className="pb-8">
          <AntiheroChoice onChoose={onChoose} busy={state.choosing} />
        </Container>
      ) : null}

      {complete && state.character ? (
        <Container className="pb-6">
          {/* Natural break after the reveal; never blocks the character (Phase 9). */}
          <AdSlot />
        </Container>
      ) : null}

      {complete && state.character ? (
        <Container className="pb-12">
          <section aria-labelledby="complete-title" data-testid="completed-character">
            <h2 id="complete-title" className="font-display text-3xl font-bold text-ink">
              Your character is complete
            </h2>
            <p className="mt-2 mb-6 max-w-[60ch] text-ink-muted">
              {state.character.antiheroPath
                ? PATH_REACTIONS[state.character.antiheroPath]
                : "Every wheel has stopped. This character is now saved and can be shared."}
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
                onClick={onStart}
                aria-disabled={starting || undefined}
                aria-busy={starting || undefined}
              >
                {starting ? "Starting…" : "Create another character"}
              </Button>
            </div>

            {/* Arena Challenge Banner */}
            <div className="mt-8 rounded-card border border-line-strong bg-surface p-6 shadow-xl" data-testid="arena-challenge">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
                <div className="space-y-1 text-center sm:text-left">
                  <div className="flex items-center justify-center sm:justify-start gap-2">
                    <Swords className="size-4 text-accent" />
                    <span className="text-xs font-bold uppercase tracking-widest text-accent">
                      The Battle Arena
                    </span>
                  </div>
                  {state.character.alignment === "hero" ? (
                    <>
                      <h3 className="font-display text-xl text-ink">
                        Do you want to test your character and see if Heroes win?
                      </h3>
                      <p className="text-sm text-ink-muted">
                        Pitch {state.character.name} against a dread villain in deterministic 1v1 combat.
                      </p>
                    </>
                  ) : state.character.alignment === "villain" ? (
                    <>
                      <h3 className="font-display text-xl text-ink">
                        Do you want to test your character and see if Villains win?
                      </h3>
                      <p className="text-sm text-ink-muted">
                        Unleash {state.character.name} against a valiant hero in deterministic 1v1 combat.
                      </p>
                    </>
                  ) : (
                    <>
                      <h3 className="font-display text-xl text-ink">
                        Do you want to support Mankind or destroy Mankind?
                      </h3>
                      <p className="text-sm text-ink-muted">
                        An Antihero answers to no throne. Choose which side to champion in the Battle Arena.
                      </p>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
                  {state.character.alignment === "hero" ? (
                    <ButtonLink
                      href={`/arena?heroId=${state.character.id}`}
                      variant="primary"
                      size="lg"
                    >
                      <Swords className="size-4 mr-1.5" />
                      Test in Battle Arena
                    </ButtonLink>
                  ) : state.character.alignment === "villain" ? (
                    <ButtonLink
                      href={`/arena?villainId=${state.character.id}`}
                      variant="primary"
                      size="lg"
                    >
                      <Swords className="size-4 mr-1.5" />
                      Test in Battle Arena
                    </ButtonLink>
                  ) : (
                    <>
                      <ButtonLink
                        href={`/arena?heroId=${state.character.id}`}
                        variant="primary"
                        size="md"
                        className="bg-hero text-night hover:bg-hero/90"
                      >
                        <Crown className="size-4 mr-1.5" />
                        Support Mankind
                      </ButtonLink>
                      <ButtonLink
                        href={`/arena?villainId=${state.character.id}`}
                        variant="primary"
                        size="md"
                        className="bg-villain text-night hover:bg-villain/90"
                      >
                        <Skull className="size-4 mr-1.5" />
                        Destroy Mankind
                      </ButtonLink>
                    </>
                  )}
                </div>
              </div>
            </div>
            {support ? (
              <div className="mt-8">
                <SupportSection donation={support.donation} link={support.link} qr={support.qr} />
              </div>
            ) : null}
          </section>
        </Container>
      ) : null}

      <Container>
        <section aria-labelledby="board-title">
          <h2 id="board-title" className="mb-6 font-display text-3xl text-ink">
            Results
          </h2>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-x-6 gap-y-8">
            {ordered.map((wheel) => {
              const id = wheel.id as WheelId;
              return (
                <WheelCard
                  key={id}
                  wheel={wheel}
                  state={state.wheels[id]}
                  readOnly
                  reaction={
                    state.wheels[id].status === "revealed" ? reactions.get(id)?.text : undefined
                  }
                />
              );
            })}
          </ul>
        </section>
      </Container>

      <p role="status" aria-live="polite" className="sr-only" data-testid="announcer">
        {announcement}
      </p>
    </>
  );
}
