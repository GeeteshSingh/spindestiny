"use client";

import { useCallback, useEffect, useLayoutEffect, useReducer, useRef } from "react";
import type { ApiError, SpinApi, WheelId } from "@/lib/client/spin-api";
import { initialSpinState, spinReducer, type SpinState } from "@/lib/client/spin-state";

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
      return "Something went wrong on our side. Try again.";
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
  options: { reducedMotion?: () => boolean; hasSessionCookie?: boolean } = {}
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

  const start = useCallback(async (): Promise<boolean> => {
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
    const result = await api.start(idempotencyKey.current);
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
  }, [api]);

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

  const revealAll = useCallback(async () => {
    if (inflight.current.has("complete")) return;
    inflight.current.add("complete");
    dispatch({ type: "complete-requested" });
    const result = await api.complete();
    inflight.current.delete("complete");
    if (!mounted.current) return;
    if (result.ok) {
      dispatch({
        type: "complete-succeeded",
        session: result.data.session,
        animate: !reducedMotion(),
      });
    } else if (result.error.kind === "no_session" || result.error.kind === "expired") {
      dispatch({ type: "session-lost", reason: result.error.kind });
    } else {
      dispatch({ type: "complete-failed", message: errorMessage(result.error) });
    }
  }, [api, reducedMotion]);

  const animationFinished = useCallback((wheel: WheelId) => {
    dispatch({ type: "animation-finished", wheel });
  }, []);

  return { state, start, reveal, revealAll, animationFinished, reload: load };
}
