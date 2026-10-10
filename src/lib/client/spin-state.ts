import type { PublicCharacter, SessionView, WheelId, WheelResult } from "./spin-api";

/**
 * Client-side state for the spin experience. Pure reducer, no I/O.
 *
 * Invariants:
 * - Results only ever come from server responses; nothing is generated here.
 * - A wheel's result is displayed only in the "revealed" status (after its animation).
 * - Revealed wheels never revert, whatever order responses arrive in.
 * - The character comes only from a server session whose status is "completed".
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

export type WheelStatus = "idle" | "pending" | "spinning" | "revealed" | "failed";
export type WheelUi = { status: WheelStatus; result: WheelResult | null; error: string | null };
export type Phase = "loading" | "load-error" | "no-session" | "starting" | "active" | "expired";

export type SpinState = {
  phase: Phase;
  wheels: Record<WheelId, WheelUi>;
  character: PublicCharacter | null;
  completing: boolean;
  notice: { tone: "error" | "info"; message: string } | null;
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
  | { type: "session-lost"; reason: "expired" | "no_session" };

const idle = (): WheelUi => ({ status: "idle", result: null, error: null });

function emptyWheels(): Record<WheelId, WheelUi> {
  return Object.fromEntries(WHEEL_IDS.map((id) => [id, idle()])) as Record<WheelId, WheelUi>;
}

export function initialSpinState(phase: "loading" | "no-session" = "loading"): SpinState {
  return { phase, wheels: emptyWheels(), character: null, completing: false, notice: null };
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
  return { ...state, wheels, character: state.character ?? characterFrom(session) };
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
      return mergeSession({ ...state, wheels }, action.session, {
        animate: false,
        includePending: false,
      });
    }
    case "reveal-failed": {
      if (state.wheels[action.wheel].status !== "pending") return state;
      return {
        ...state,
        wheels: {
          ...state.wheels,
          [action.wheel]: { status: "failed", result: null, error: action.message },
        },
      };
    }
    case "animation-finished": {
      const wheel = state.wheels[action.wheel];
      if (wheel.status !== "spinning") return state;
      return {
        ...state,
        wheels: { ...state.wheels, [action.wheel]: { ...wheel, status: "revealed" } },
      };
    }

    case "complete-requested":
      if (!canRevealAll(state)) return state;
      return { ...state, completing: true, notice: null };
    case "complete-succeeded":
      return {
        ...mergeSession(state, action.session, { animate: action.animate, includePending: true }),
        completing: false,
      };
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
  }
}

export function revealedCount(state: SpinState): number {
  return WHEEL_IDS.filter((id) => state.wheels[id].status === "revealed").length;
}

/** The card appears only for a server-confirmed character once every wheel has finished. */
export function showCharacter(state: SpinState): boolean {
  return state.character !== null && revealedCount(state) === WHEEL_IDS.length;
}

export function canRevealAll(state: SpinState): boolean {
  return (
    state.phase === "active" &&
    !state.completing &&
    state.character === null &&
    WHEEL_IDS.some(
      (id) => state.wheels[id].status === "idle" || state.wheels[id].status === "failed"
    )
  );
}
