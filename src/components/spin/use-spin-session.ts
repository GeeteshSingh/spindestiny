"use client";

import { useCallback, useEffect, useLayoutEffect, useReducer, useRef } from "react";
import type { ApiError, SpinApi, WheelId } from "@/lib/client/spin-api";
import {
  initialSpinState,
  isBusy,
  nextWheel,
  spinReducer,
  type SpinState,
} from "@/lib/client/spin-state";

/** How long a result stays on screen before the next spin (ms). */
export type SequenceTimings = {
  dwellMs: number;
  suspenseMs: number;
  finalMs: number;
  /** Hold on the stopped final reel before the reveal (the stage applies it). */
  finalBeatMs: number;
};
export const DEFAULT_TIMINGS: SequenceTimings = {
  dwellMs: 1500, // after each stat and trait
  suspenseMs: 2500, // after the companion, before the final (alignment) spin
  finalMs: 2000, // after the alignment, before the card or the Antihero choice
  finalBeatMs: 700, // the final reel has stopped; a breath, then the reveal
};

function dwellFor(wheel: WheelId, t: SequenceTimings): number {
  if (wheel === "companion") return t.suspenseMs;
  if (wheel === "alignment") return t.finalMs;
  return t.dwellMs;
}

export function errorMessage(error: ApiError): string {
  switch (error.kind) {
    case "network":
    case "timeout":
      return "Connection problem. Anything already decided is safe on our server. Try again.";
    case "rate_limited":
      return error.retryAfterSeconds
        ? `Too many requests in a short time. Try again in ${error.retryAfterSeconds} seconds.`
        : "Too many requests in a short time. Try again shortly.";
    case "server":
      return "The game server couldn't complete that just now. Anything already revealed is saved, so try again in a minute. If it keeps happening, the site is having a problem on our side.";
    case "conflict":
      return "That didn't match your character's progress. Reload the page to continue.";
    default:
      return "That request wasn't accepted. Reload the page and try again.";
  }
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Drives the spin experience against the server. All outcomes come from the API.
 *
 * - The Idempotency-Key for a new session is created with crypto.randomUUID(), kept in a
 *   ref (memory only) and reused for every retry of that start, so a lost response can
 *   never create a second session. It is discarded once the start succeeds.
 * - `inflight` de-duplicates synchronously (double clicks fire before React re-renders).
 */
export function useSpinSession(
  api: SpinApi,
  options: {
    reducedMotion?: () => boolean;
    hasSessionCookie?: boolean;
    timings?: SequenceTimings;
  } = {}
) {
  // Without a session cookie there is nothing to resume, so skip the lookup (and its 404).
  const hasSessionCookie = options.hasSessionCookie ?? true;
  const [state, dispatch] = useReducer(spinReducer, hasSessionCookie, (has) =>
    initialSpinState(has ? "loading" : "no-session")
  );
  const stateRef = useRef<SpinState>(state);
  const idempotencyKey = useRef<string | null>(null);
  const inflight = useRef(new Set<string>());
  const mounted = useRef(true);
  const reducedMotion = options.reducedMotion ?? prefersReducedMotion;
  const timings = options.timings ?? DEFAULT_TIMINGS;

  // Layout effect: handlers see the committed state before the next paint (and click).
  useLayoutEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    const result = await api.getCurrent();
    if (!mounted.current) return;
    if (result.ok) dispatch({ type: "loaded", session: result.data.session });
    else if (result.error.kind === "no_session") dispatch({ type: "loaded-none" });
    else if (result.error.kind === "expired") dispatch({ type: "loaded-expired" });
    else dispatch({ type: "load-failed", message: errorMessage(result.error) });
  }, [api]);

  useEffect(() => {
    if (hasSessionCookie) void load();
  }, [load, hasSessionCookie]);

  const start = useCallback(
    async (playerName: string): Promise<boolean> => {
      if (inflight.current.has("start")) return false;
      const phase = stateRef.current.phase;
      if (phase === "loading" || phase === "starting") return false;
      inflight.current.add("start");
      dispatch({ type: "start-requested" });
      try {
        idempotencyKey.current ??= crypto.randomUUID();
      } catch {
        // Only available in secure contexts (HTTPS or localhost).
        inflight.current.delete("start");
        dispatch({
          type: "start-failed",
          message:
            "Your browser couldn't start a secure session. Use an up-to-date browser over HTTPS.",
        });
        return false;
      }
      const result = await api.start(idempotencyKey.current, playerName);
      inflight.current.delete("start");
      if (!mounted.current) return false;
      if (result.ok) {
        idempotencyKey.current = null;
        dispatch({ type: "start-succeeded", session: result.data.session });
        return true;
      }
      // Keep the key: retrying this start must reuse it.
      dispatch({ type: "start-failed", message: errorMessage(result.error) });
      return false;
    },
    [api]
  );

  const reveal = useCallback(
    async (wheel: WheelId) => {
      const current = stateRef.current;
      const status = current.wheels[wheel].status;
      if (inflight.current.has(wheel) || current.phase !== "active") return;
      if (status !== "idle" && status !== "failed") return;
      inflight.current.add(wheel);
      dispatch({ type: "reveal-requested", wheel });
      const result = await api.reveal(wheel);
      inflight.current.delete(wheel);
      if (!mounted.current) return;
      if (result.ok) {
        dispatch({
          type: "reveal-succeeded",
          wheel,
          result: result.data.result,
          session: result.data.session,
          animate: !reducedMotion(),
        });
      } else if (result.error.kind === "no_session" || result.error.kind === "expired") {
        dispatch({ type: "session-lost", reason: result.error.kind });
      } else {
        dispatch({ type: "reveal-failed", wheel, message: errorMessage(result.error) });
      }
    },
    [api, reducedMotion]
  );

  /** "Skip to the end": the server reveals the rest in order; results appear at once. */
  const revealAll = useCallback(async () => {
    if (inflight.current.has("complete")) return;
    inflight.current.add("complete");
    dispatch({ type: "complete-requested" });
    const result = await api.complete();
    inflight.current.delete("complete");
    if (!mounted.current) return;
    if (result.ok) {
      dispatch({ type: "complete-succeeded", session: result.data.session, animate: false });
    } else if (result.error.kind === "no_session" || result.error.kind === "expired") {
      dispatch({ type: "session-lost", reason: result.error.kind });
    } else {
      dispatch({ type: "complete-failed", message: errorMessage(result.error) });
    }
  }, [api]);

  const chooseAntiheroPath = useCallback(
    async (path: "save" | "destroy") => {
      if (inflight.current.has("choice") || !stateRef.current.pendingChoice) return;
      inflight.current.add("choice");
      dispatch({ type: "choice-requested" });
      const result = await api.chooseAntiheroPath(path);
      inflight.current.delete("choice");
      if (!mounted.current) return;
      if (result.ok) dispatch({ type: "choice-succeeded", session: result.data.session });
      else if (result.error.kind === "no_session" || result.error.kind === "expired")
        dispatch({ type: "session-lost", reason: result.error.kind });
      else dispatch({ type: "choice-failed", message: errorMessage(result.error) });
    },
    [api]
  );

  /**
   * One click runs everything: starts a session if needed, then the automatic sequence.
   * Also "Continue" after a refresh, a pause or a failed request.
   */
  const run = useCallback(
    async (playerName?: string) => {
      const { phase, character } = stateRef.current;
      // A finished character ("Create another character") also needs a new session.
      if (phase === "no-session" || phase === "expired" || character) {
        if (playerName === undefined || !(await start(playerName))) return false;
      }
      dispatch({ type: "sequence-started" });
      return true;
    },
    [start]
  );

  const pause = useCallback(() => dispatch({ type: "sequence-paused" }), []);

  // Sequence driver: reveal the next wheel when nothing is busy or on display.
  useEffect(() => {
    if (state.sequence !== "running" || state.dwell !== null || state.completing) return;
    if (isBusy(state)) return;
    const next = nextWheel(state);
    if (next) void reveal(next);
  }, [state, reveal]);

  // Dwell: keep the landed result (and its reaction) on screen, then move on.
  useEffect(() => {
    if (state.dwell === null || state.sequence !== "running") return;
    const timer = setTimeout(
      () => dispatch({ type: "dwell-finished" }),
      dwellFor(state.dwell, timings)
    );
    return () => clearTimeout(timer);
  }, [state.dwell, state.sequence, timings]);

  const animationFinished = useCallback((wheel: WheelId) => {
    dispatch({ type: "animation-finished", wheel });
  }, []);

  return {
    state,
    start,
    run,
    pause,
    reveal,
    revealAll,
    chooseAntiheroPath,
    animationFinished,
    reload: load,
  };
}
