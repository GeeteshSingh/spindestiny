import type { PublicCharacter, SessionView, WheelId, WheelResult } from "./spin-api";

/**
 * Client-side state for the spin experience. Pure reducer, no I/O.
 *
 * Invariants:
 * - Results only ever come from server responses; nothing is generated here.
 * - A wheel's result is displayed only in the "revealed" status (after its animation).
 * - Revealed wheels never revert, whatever order responses arrive in.
 * - The character comes only from a server session whose status is "completed".
 * - The automatic sequence (Phase 4 Amendment A) reveals wheels in REVEAL_ORDER, one at a
 *   time; after each result lands it "dwells" (result and reaction on screen) before the
 *   next spin. The hook drives it; this reducer only records where it is.
 */

/** Canonical order; must match the server's allWheelIds(rules) (unit-tested). */
export const WHEEL_IDS: readonly WheelId[] = [
  "alignment",
  "strength",
  "speed",
  "intelligence",
  "durability",
  "stamina",
  "luck",
  "power",
  "ability",
  "weapon",
  "companion",
];

/** Reveal order (ADR-026): six stats, four traits, alignment last. Matches the server. */
export const REVEAL_ORDER: readonly WheelId[] = [
  "strength",
  "speed",
  "intelligence",
  "durability",
  "stamina",
  "luck",
  "power",
  "ability",
  "weapon",
  "companion",
  "alignment",
];

export type SequenceStatus = "idle" | "running" | "paused";

export type WheelStatus = "idle" | "pending" | "spinning" | "revealed" | "failed";
export type WheelUi = { status: WheelStatus; result: WheelResult | null; error: string | null };
export type Phase = "loading" | "load-error" | "no-session" | "starting" | "active" | "expired";

export type SpinState = {
  phase: Phase;
  wheels: Record<WheelId, WheelUi>;
  character: PublicCharacter | null;
  completing: boolean;
  notice: { tone: "error" | "info"; message: string } | null;
  /** The automatic sequence: idle (not started or finished), running or paused. */
  sequence: SequenceStatus;
  /** Wheel whose result is on display before the sequence moves on; null otherwise. */
  dwell: WheelId | null;
  /** The server is waiting for the Antihero's choice. */
  pendingChoice: boolean;
  choosing: boolean;
};

export type SpinAction =
  | { type: "loaded"; session: SessionView }
  | { type: "loaded-none" }
  | { type: "loaded-expired" }
  | { type: "load-failed"; message: string }
  | { type: "start-requested" }
  | { type: "start-succeeded"; session: SessionView }
  | { type: "start-failed"; message: string }
  | { type: "reveal-requested"; wheel: WheelId }
  | {
      type: "reveal-succeeded";
      wheel: WheelId;
      result: WheelResult;
      session: SessionView;
      animate: boolean;
    }
  | { type: "reveal-failed"; wheel: WheelId; message: string }
  | { type: "animation-finished"; wheel: WheelId }
  | { type: "complete-requested" }
  | { type: "complete-succeeded"; session: SessionView; animate: boolean }
  | { type: "complete-failed"; message: string }
  | { type: "session-lost"; reason: "expired" | "no_session" }
  | { type: "sequence-started" }
  | { type: "sequence-paused" }
  | { type: "dwell-finished" }
  | { type: "choice-requested" }
  | { type: "choice-succeeded"; session: SessionView }
  | { type: "choice-failed"; message: string };

const idle = (): WheelUi => ({ status: "idle", result: null, error: null });

function emptyWheels(): Record<WheelId, WheelUi> {
  return Object.fromEntries(WHEEL_IDS.map((id) => [id, idle()])) as Record<WheelId, WheelUi>;
}

export function initialSpinState(phase: "loading" | "no-session" = "loading"): SpinState {
  return {
    phase,
    wheels: emptyWheels(),
    character: null,
    completing: false,
    notice: null,
    sequence: "idle",
    dwell: null,
    pendingChoice: false,
    choosing: false,
  };
}

function serverResults(session: SessionView): Map<WheelId, WheelResult> {
  const map = new Map<WheelId, WheelResult>();
  for (const wheel of session.wheels) {
    if (wheel.revealed && wheel.result && wheel.result.wheel === wheel.id)
      map.set(wheel.id, wheel.result);
  }
  return map;
}

function characterFrom(session: SessionView): PublicCharacter | null {
  return session.status === "completed" && session.character ? session.character : null;
}

/** Fresh state from a server session (load, start, resume). */
function fromSession(session: SessionView): SpinState {
  const wheels = emptyWheels();
  for (const [id, result] of serverResults(session))
    wheels[id] = { status: "revealed", result, error: null };
  return {
    phase: session.status === "expired" ? "expired" : "active",
    wheels,
    character: characterFrom(session),
    completing: false,
    notice: null,
    sequence: "idle",
    dwell: null,
    pendingChoice: session.pendingChoice === "antihero_path",
    choosing: false,
  };
}

/**
 * Applies server-revealed results to wheels that are idle or failed. Never touches
 * wheels that are pending (their own response will arrive), spinning or revealed.
 */
function mergeSession(
  state: SpinState,
  session: SessionView,
  options: { animate: boolean; includePending: boolean }
): SpinState {
  const wheels = { ...state.wheels };
  for (const [id, result] of serverResults(session)) {
    const status = wheels[id].status;
    if (
      status === "idle" ||
      status === "failed" ||
      (options.includePending && status === "pending")
    ) {
      wheels[id] = { status: options.animate ? "spinning" : "revealed", result, error: null };
    }
  }
  return {
    ...state,
    wheels,
    character: state.character ?? characterFrom(session),
    pendingChoice: session.pendingChoice === "antihero_path",
  };
}

/** While the sequence runs, a wheel that has just landed starts its dwell. */
function landed(state: SpinState, wheel: WheelId): SpinState {
  return state.sequence === "running" ? { ...state, dwell: wheel } : state;
}

export function spinReducer(state: SpinState, action: SpinAction): SpinState {
  switch (action.type) {
    case "loaded":
    case "start-succeeded":
      return fromSession(action.session);
    case "loaded-none":
      return { ...initialSpinState(), phase: "no-session" };
    case "loaded-expired":
      return { ...initialSpinState(), phase: "expired" };
    case "load-failed":
      return {
        ...initialSpinState(),
        phase: "load-error",
        notice: { tone: "error", message: action.message },
      };
    case "start-requested":
      if (state.phase === "starting" || state.phase === "loading") return state;
      return { ...state, phase: "starting", notice: null };
    case "start-failed":
      if (state.phase !== "starting") return state;
      return {
        ...state,
        phase: state.character ? "active" : "no-session",
        notice: { tone: "error", message: action.message },
      };

    case "reveal-requested": {
      const wheel = state.wheels[action.wheel];
      if (state.phase !== "active" || (wheel.status !== "idle" && wheel.status !== "failed"))
        return state;
      return {
        ...state,
        notice: null,
        wheels: {
          ...state.wheels,
          [action.wheel]: { status: "pending", result: null, error: null },
        },
      };
    }
    case "reveal-succeeded": {
      if (state.wheels[action.wheel].status !== "pending") return state;
      if (action.result.wheel !== action.wheel) {
        return {
          ...state,
          wheels: {
            ...state.wheels,
            [action.wheel]: {
              status: "failed",
              result: null,
              error: "Unexpected response. Try again.",
            },
          },
        };
      }
      const wheels = {
        ...state.wheels,
        [action.wheel]: {
          status: action.animate ? ("spinning" as const) : ("revealed" as const),
          result: action.result,
          error: null,
        },
      };
      // Other wheels revealed elsewhere (another tab) appear without animation.
      const merged = mergeSession({ ...state, wheels }, action.session, {
        animate: false,
        includePending: false,
      });
      return action.animate ? merged : landed(merged, action.wheel);
    }
    case "reveal-failed": {
      if (state.wheels[action.wheel].status !== "pending") return state;
      return {
        ...state,
        // A failure pauses the sequence; "Continue" retries this wheel.
        sequence: state.sequence === "running" ? "paused" : state.sequence,
        wheels: {
          ...state.wheels,
          [action.wheel]: { status: "failed", result: null, error: action.message },
        },
      };
    }
    case "animation-finished": {
      const wheel = state.wheels[action.wheel];
      if (wheel.status !== "spinning") return state;
      return landed(
        {
          ...state,
          wheels: { ...state.wheels, [action.wheel]: { ...wheel, status: "revealed" } },
        },
        action.wheel
      );
    }

    case "complete-requested":
      if (!canRevealAll(state)) return state;
      return { ...state, completing: true, notice: null };
    case "complete-succeeded": {
      // "Skip to the end": everything appears at once and the sequence stops. A wheel that
      // was already spinning finishes immediately on its (already server-stored) result.
      const wasSpinning = WHEEL_IDS.filter((id) => state.wheels[id].status === "spinning");
      const merged = mergeSession(state, action.session, {
        animate: action.animate,
        includePending: true,
      });
      const wheels = { ...merged.wheels };
      for (const id of wasSpinning) wheels[id] = { ...wheels[id], status: "revealed" };
      return { ...merged, wheels, completing: false, sequence: "idle", dwell: null };
    }
    case "complete-failed":
      return { ...state, completing: false, notice: { tone: "error", message: action.message } };

    case "session-lost":
      return {
        ...initialSpinState(),
        phase: action.reason === "expired" ? "expired" : "no-session",
        notice: {
          tone: "info",
          message:
            action.reason === "expired"
              ? "This character's 7-day window has ended. Start a new one."
              : "We couldn't find your session. Start a new character.",
        },
      };

    case "sequence-started":
      if (state.phase !== "active" || state.character || nextWheel(state) === null) return state;
      return { ...state, sequence: "running", notice: null };
    case "sequence-paused":
      return state.sequence === "running" ? { ...state, sequence: "paused" } : state;
    case "dwell-finished": {
      if (state.dwell === null) return state;
      // After the last wheel the sequence is done; the card or the choice appears.
      const done = nextWheel({ ...state, dwell: null }) === null;
      return { ...state, dwell: null, sequence: done ? "idle" : state.sequence };
    }

    case "choice-requested":
      if (!state.pendingChoice || state.choosing) return state;
      return { ...state, choosing: true, notice: null };
    case "choice-succeeded":
      return {
        ...mergeSession(state, action.session, { animate: false, includePending: false }),
        choosing: false,
      };
    case "choice-failed":
      return { ...state, choosing: false, notice: { tone: "error", message: action.message } };
  }
}

/** The next wheel the sequence should reveal, or null when every wheel is revealed. */
export function nextWheel(state: SpinState): WheelId | null {
  return REVEAL_ORDER.find((id) => state.wheels[id].status !== "revealed") ?? null;
}

/** A wheel is waiting for the server or animating. */
export function isBusy(state: SpinState): boolean {
  return REVEAL_ORDER.some((id) => {
    const status = state.wheels[id].status;
    return status === "pending" || status === "spinning";
  });
}

/** The Antihero choice is shown once every wheel has landed and its dwell is over. */
export function showChoice(state: SpinState): boolean {
  return state.pendingChoice && state.dwell === null && nextWheel(state) === null;
}

export function revealedCount(state: SpinState): number {
  return WHEEL_IDS.filter((id) => state.wheels[id].status === "revealed").length;
}

/** The card appears only for a server-confirmed character once every wheel has finished. */
export function showCharacter(state: SpinState): boolean {
  return (
    state.character !== null && revealedCount(state) === WHEEL_IDS.length && state.dwell === null
  );
}

export function canRevealAll(state: SpinState): boolean {
  return (
    state.phase === "active" &&
    !state.completing &&
    state.character === null &&
    // Any wheel not yet revealed, including one spinning (Skip finishes it at once).
    WHEEL_IDS.some((id) => state.wheels[id].status !== "revealed")
  );
}
