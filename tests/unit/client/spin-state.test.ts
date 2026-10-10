// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  REVEAL_ORDER,
  WHEEL_IDS,
  canRevealAll,
  initialSpinState,
  nextWheel,
  revealedCount,
  showCharacter,
  showChoice,
  spinReducer,
  type SpinAction,
  type SpinState,
} from "@/lib/client/spin-state";
import type { SessionView, WheelId, WheelResult } from "@/lib/client/spin-api";
import { rulesV1 } from "@/lib/generation/rules-v1";
import { allWheelIds } from "@/lib/sessions/view";

const results: Record<WheelId, WheelResult> = {
  alignment: { wheel: "alignment", kind: "alignment", alignment: "villain" },
  strength: { wheel: "strength", kind: "stat", value: 72, band: "strong" },
  speed: { wheel: "speed", kind: "stat", value: 58, band: "capable" },
  intelligence: { wheel: "intelligence", kind: "stat", value: 34, band: "ordinary" },
  durability: { wheel: "durability", kind: "stat", value: 88, band: "exceptional" },
  stamina: { wheel: "stamina", kind: "stat", value: 63, band: "strong" },
  luck: { wheel: "luck", kind: "stat", value: 9, band: "feeble" },
  power: { wheel: "power", kind: "trait", optionId: "stormcall", label: "Stormcall", tier: "rare" },
  ability: {
    wheel: "ability",
    kind: "trait",
    optionId: "night-sight",
    label: "Night sight",
    tier: "common",
  },
  weapon: {
    wheel: "weapon",
    kind: "trait",
    optionId: "tide-iron-glaive",
    label: "Tide-iron glaive",
    tier: "uncommon",
  },
  companion: {
    wheel: "companion",
    kind: "trait",
    optionId: "lantern-owl",
    label: "Lantern owl",
    tier: "common",
  },
};

const character = {
  id: "0a1b2c3d4e5f",
  name: "Captain Ashveil the Unbending",
  alignment: "villain",
  rarity: "uncommon",
  score: 338,
} as unknown as NonNullable<SessionView["character"]>;

function sessionWith(revealed: WheelId[], status: SessionView["status"] = "open"): SessionView {
  return {
    status,
    createdAt: "2026-10-11T06:00:00.000Z",
    expiresAt: "2026-10-18T06:00:00.000Z",
    rulesVersion: 1,
    revealedCount: revealed.length,
    totalWheels: 11,
    wheels: WHEEL_IDS.map((id) => ({
      id,
      kind: results[id].kind,
      label: id,
      revealed: revealed.includes(id),
      ...(revealed.includes(id) ? { result: results[id] } : {}),
    })),
    pendingChoice: null,
    ...(status === "completed" ? { character } : {}),
  };
}

function run(...actions: SpinAction[]): SpinState {
  return actions.reduce(spinReducer, initialSpinState());
}

const active = (revealed: WheelId[] = []) =>
  run({ type: "loaded", session: sessionWith(revealed) });

describe("wheel identifiers", () => {
  it("match the server's 11 wheels in the canonical order", () => {
    expect(WHEEL_IDS).toEqual(allWheelIds(rulesV1));
    expect(WHEEL_IDS).toHaveLength(11);
  });
});

describe("loading and starting", () => {
  it("starts in a loading state with every wheel idle and nothing to show", () => {
    const state = initialSpinState();
    expect(state.phase).toBe("loading");
    expect(
      WHEEL_IDS.every(
        (id) => state.wheels[id].status === "idle" && state.wheels[id].result === null
      )
    ).toBe(true);
  });

  it("restores revealed wheels from the server without animation (resume)", () => {
    const state = active(["luck", "power"]);
    expect(state.phase).toBe("active");
    expect(state.wheels.luck).toEqual({ status: "revealed", result: results.luck, error: null });
    expect(state.wheels.strength.status).toBe("idle");
    expect(revealedCount(state)).toBe(2);
  });

  it("restores a completed session with its server character", () => {
    const state = run({ type: "loaded", session: sessionWith([...WHEEL_IDS], "completed") });
    expect(showCharacter(state)).toBe(true);
    expect(state.character).toBe(character);
  });

  it("maps no session and expiry", () => {
    expect(run({ type: "loaded-none" }).phase).toBe("no-session");
    expect(run({ type: "loaded-expired" }).phase).toBe("expired");
  });

  it("only one start can be in flight", () => {
    const starting = run({ type: "loaded-none" }, { type: "start-requested" });
    expect(starting.phase).toBe("starting");
    expect(spinReducer(starting, { type: "start-requested" })).toBe(starting);
  });

  it("a failed start returns to no-session with a message and no wheels revealed", () => {
    const state = run(
      { type: "loaded-none" },
      { type: "start-requested" },
      { type: "start-failed", message: "Try again." }
    );
    expect(state.phase).toBe("no-session");
    expect(state.notice).toEqual({ tone: "error", message: "Try again." });
    expect(revealedCount(state)).toBe(0);
  });
});

describe("revealing", () => {
  it("ignores a duplicate request while one is pending", () => {
    const pending = spinReducer(active(), { type: "reveal-requested", wheel: "luck" });
    expect(pending.wheels.luck.status).toBe("pending");
    expect(spinReducer(pending, { type: "reveal-requested", wheel: "luck" })).toBe(pending);
  });

  it("ignores reveal requests before a session exists", () => {
    const none = run({ type: "loaded-none" });
    expect(spinReducer(none, { type: "reveal-requested", wheel: "luck" })).toBe(none);
  });

  it("holds the server result while spinning and shows it only after the animation", () => {
    const spinning = run(
      { type: "loaded", session: sessionWith([]) },
      { type: "reveal-requested", wheel: "luck" },
      {
        type: "reveal-succeeded",
        wheel: "luck",
        result: results.luck,
        session: sessionWith(["luck"]),
        animate: true,
      }
    );
    expect(spinning.wheels.luck.status).toBe("spinning");
    expect(spinning.wheels.luck.result).toEqual(results.luck);
    expect(revealedCount(spinning)).toBe(0);
    const done = spinReducer(spinning, { type: "animation-finished", wheel: "luck" });
    expect(done.wheels.luck.status).toBe("revealed");
    expect(revealedCount(done)).toBe(1);
  });

  it("reveals immediately when animation is off (reduced motion)", () => {
    const state = run(
      { type: "loaded", session: sessionWith([]) },
      { type: "reveal-requested", wheel: "luck" },
      {
        type: "reveal-succeeded",
        wheel: "luck",
        result: results.luck,
        session: sessionWith(["luck"]),
        animate: false,
      }
    );
    expect(state.wheels.luck.status).toBe("revealed");
  });

  it("a failed reveal is retryable and never shows a result", () => {
    const failed = run(
      { type: "loaded", session: sessionWith([]) },
      { type: "reveal-requested", wheel: "luck" },
      { type: "reveal-failed", wheel: "luck", message: "Network problem." }
    );
    expect(failed.wheels.luck).toEqual({
      status: "failed",
      result: null,
      error: "Network problem.",
    });
    expect(
      spinReducer(failed, { type: "reveal-requested", wheel: "luck" }).wheels.luck.status
    ).toBe("pending");
  });

  it("rejects a response whose result is for a different wheel", () => {
    const state = run(
      { type: "loaded", session: sessionWith([]) },
      { type: "reveal-requested", wheel: "luck" },
      {
        type: "reveal-succeeded",
        wheel: "luck",
        result: results.speed,
        session: sessionWith(["speed"]),
        animate: false,
      }
    );
    expect(state.wheels.luck.status).toBe("failed");
    expect(state.wheels.luck.result).toBeNull();
  });

  it("independent wheels resolving out of order keep their own results", () => {
    const state = run(
      { type: "loaded", session: sessionWith([]) },
      { type: "reveal-requested", wheel: "luck" },
      { type: "reveal-requested", wheel: "power" },
      // power's response (sent second) arrives first and already includes luck
      {
        type: "reveal-succeeded",
        wheel: "power",
        result: results.power,
        session: sessionWith(["luck", "power"]),
        animate: true,
      },
      // luck's older response arrives last and does not include power
      {
        type: "reveal-succeeded",
        wheel: "luck",
        result: results.luck,
        session: sessionWith(["luck"]),
        animate: true,
      },
      { type: "animation-finished", wheel: "power" },
      { type: "animation-finished", wheel: "luck" }
    );
    expect(state.wheels.luck).toEqual({ status: "revealed", result: results.luck, error: null });
    expect(state.wheels.power).toEqual({ status: "revealed", result: results.power, error: null });
  });

  it("a stale session never hides an already revealed wheel", () => {
    const state = run(
      { type: "loaded", session: sessionWith(["strength"]) },
      { type: "reveal-requested", wheel: "luck" },
      {
        type: "reveal-succeeded",
        wheel: "luck",
        result: results.luck,
        session: sessionWith(["luck"]),
        animate: false,
      }
    );
    expect(state.wheels.strength.status).toBe("revealed");
  });

  it("does not let a response for a pending wheel be applied twice", () => {
    const state = run(
      { type: "loaded", session: sessionWith([]) },
      { type: "reveal-requested", wheel: "luck" },
      {
        type: "reveal-succeeded",
        wheel: "luck",
        result: results.luck,
        session: sessionWith(["luck"]),
        animate: false,
      }
    );
    expect(
      spinReducer(state, {
        type: "reveal-succeeded",
        wheel: "luck",
        result: results.speed,
        session: sessionWith(["luck"]),
        animate: false,
      })
    ).toBe(state);
  });
});

describe("completion is server-controlled", () => {
  it("shows the character only when the server says completed and every wheel has finished", () => {
    const tenRevealed = WHEEL_IDS.slice(0, 10);
    let state = active(tenRevealed);
    expect(showCharacter(state)).toBe(false);
    state = run(
      { type: "loaded", session: sessionWith(tenRevealed) },
      { type: "reveal-requested", wheel: "companion" },
      {
        type: "reveal-succeeded",
        wheel: "companion",
        result: results.companion,
        session: sessionWith([...WHEEL_IDS], "completed"),
        animate: true,
      }
    );
    expect(state.character).toBe(character);
    expect(showCharacter(state)).toBe(false); // still spinning
    state = spinReducer(state, { type: "animation-finished", wheel: "companion" });
    expect(showCharacter(state)).toBe(true);
  });

  it("never shows a character from an open session, even if every wheel is revealed locally", () => {
    const state = active([...WHEEL_IDS]); // server still says "open", no character
    expect(showCharacter(state)).toBe(false);
  });

  it("reveal-all animates every remaining wheel from the server response", () => {
    let state = spinReducer(active(["luck"]), { type: "complete-requested" });
    expect(state.completing).toBe(true);
    expect(canRevealAll(state)).toBe(false);
    state = spinReducer(state, {
      type: "complete-succeeded",
      session: sessionWith([...WHEEL_IDS], "completed"),
      animate: true,
    });
    expect(state.completing).toBe(false);
    expect(state.wheels.luck.status).toBe("revealed");
    expect(
      WHEEL_IDS.filter((id) => id !== "luck").every((id) => state.wheels[id].status === "spinning")
    ).toBe(true);
    for (const id of WHEEL_IDS)
      state = spinReducer(state, { type: "animation-finished", wheel: id });
    expect(showCharacter(state)).toBe(true);
  });

  it("a failed reveal-all leaves wheels as they were", () => {
    const state = run(
      { type: "loaded", session: sessionWith(["luck"]) },
      { type: "complete-requested" },
      { type: "complete-failed", message: "Try again." }
    );
    expect(revealedCount(state)).toBe(1);
    expect(state.completing).toBe(false);
    expect(state.notice?.message).toBe("Try again.");
  });

  it("losing the session clears local results", () => {
    const state = spinReducer(active(["luck"]), { type: "session-lost", reason: "expired" });
    expect(state.phase).toBe("expired");
    expect(revealedCount(state)).toBe(0);
    expect(state.character).toBeNull();
  });
});

describe("automatic sequence (Phase 4 Amendment A)", () => {
  const land = (state: SpinState, wheel: WheelId, animate = false) =>
    (
      [
        { type: "reveal-requested", wheel },
        {
          type: "reveal-succeeded",
          wheel,
          result: results[wheel],
          session: sessionWith([wheel]),
          animate,
        },
        ...(animate ? [{ type: "animation-finished", wheel }] : []),
      ] as SpinAction[]
    ).reduce(spinReducer, state);

  it("reveal order matches the server: six stats, four traits, alignment last", async () => {
    const { revealOrder } = await import("@/lib/sessions/view");
    const { rulesV2 } = await import("@/lib/generation/rules-v2");
    expect([...REVEAL_ORDER]).toEqual(revealOrder(rulesV2));
    expect(REVEAL_ORDER.at(-1)).toBe("alignment");
  });

  it("starts only with an active, unfinished session", () => {
    expect(spinReducer(initialSpinState("no-session"), { type: "sequence-started" }).sequence).toBe(
      "idle"
    );
    expect(spinReducer(active(), { type: "sequence-started" }).sequence).toBe("running");
    expect(spinReducer(active([...WHEEL_IDS]), { type: "sequence-started" }).sequence).toBe("idle");
  });

  it("dwells on each landed result while running, then moves on", () => {
    let state = spinReducer(active(), { type: "sequence-started" });
    expect(nextWheel(state)).toBe("strength");
    state = land(state, "strength", true);
    expect(state.dwell).toBe("strength");
    expect(nextWheel(state)).toBe("speed");
    state = spinReducer(state, { type: "dwell-finished" });
    expect(state.dwell).toBeNull();
    expect(state.sequence).toBe("running");
  });

  it("does not dwell when not running (manual or resumed reveals)", () => {
    expect(land(active(), "strength").dwell).toBeNull();
  });

  it("finishes after the last dwell; the card and choice wait for it", () => {
    let state = spinReducer(active(REVEAL_ORDER.slice(0, 10) as WheelId[]), {
      type: "sequence-started",
    });
    state = spinReducer(spinReducer(state, { type: "reveal-requested", wheel: "alignment" }), {
      type: "reveal-succeeded",
      wheel: "alignment",
      result: results.alignment,
      session: sessionWith([...WHEEL_IDS], "completed"),
      animate: false,
    });
    expect(state.character).not.toBeNull();
    expect(showCharacter(state)).toBe(false); // still dwelling on the alignment
    state = spinReducer(state, { type: "dwell-finished" });
    expect(state.sequence).toBe("idle");
    expect(showCharacter(state)).toBe(true);
  });

  it("pauses, and a failed reveal pauses too", () => {
    let state = spinReducer(active(), { type: "sequence-started" });
    expect(spinReducer(state, { type: "sequence-paused" }).sequence).toBe("paused");
    state = spinReducer(state, { type: "reveal-requested", wheel: "strength" });
    state = spinReducer(state, { type: "reveal-failed", wheel: "strength", message: "x" });
    expect(state.sequence).toBe("paused");
    expect(nextWheel(state)).toBe("strength"); // Continue retries the same wheel
  });

  it("an Antihero waits for the choice, then completes", () => {
    const pending = { ...sessionWith([...WHEEL_IDS]), pendingChoice: "antihero_path" as const };
    let state = run({ type: "loaded", session: pending });
    expect(state.pendingChoice).toBe(true);
    expect(showChoice(state)).toBe(true);
    expect(showCharacter(state)).toBe(false);
    state = spinReducer(state, { type: "choice-requested" });
    expect(state.choosing).toBe(true);
    expect(spinReducer(state, { type: "choice-requested" })).toBe(state); // no double submit
    state = spinReducer(state, {
      type: "choice-succeeded",
      session: sessionWith([...WHEEL_IDS], "completed"),
    });
    expect(state.pendingChoice).toBe(false);
    expect(showChoice(state)).toBe(false);
    expect(showCharacter(state)).toBe(true);
  });

  it("a failed choice keeps the choice open with an error", () => {
    const pending = { ...sessionWith([...WHEEL_IDS]), pendingChoice: "antihero_path" as const };
    let state = run({ type: "loaded", session: pending }, { type: "choice-requested" });
    state = spinReducer(state, { type: "choice-failed", message: "Try again." });
    expect(state.choosing).toBe(false);
    expect(showChoice(state)).toBe(true);
    expect(state.notice?.message).toBe("Try again.");
  });
});
