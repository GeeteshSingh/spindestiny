import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { wheelPresentation } from "@/components/spin/presentation";
import { SpinExperience } from "@/components/spin/spin-experience";
import { createSound, type Sound } from "@/lib/client/audio";
import type {
  ApiResult,
  PublicCharacter,
  RevealResponse,
  SessionResponse,
  SpinApi,
  StartResponse,
  WheelId,
} from "@/lib/client/spin-api";
import { REVEAL_ORDER, WHEEL_IDS } from "@/lib/client/spin-state";
import { PLAYER_NAME_STORAGE_KEY } from "@/lib/players/display-name";
import {
  antiheroResult,
  character,
  deferred,
  results,
  sessionWith,
} from "../../helpers/spin-fixtures";

/**
 * Phase 4 Amendment A: one click runs the whole roulette. Real timers with tiny dwell
 * times; the API is faked (results come only from it).
 */

const wheels = wheelPresentation();
const TIMINGS = { dwellMs: 5, suspenseMs: 5, finalMs: 5, finalBeatMs: 5 };
const ok = <T,>(data: T): ApiResult<T> => ({ ok: true, data });
const none: ApiResult<SessionResponse> = {
  ok: false,
  error: { kind: "no_session", retryable: false },
};
const antihero: PublicCharacter = { ...character, alignment: "antihero", antiheroPath: null };

function fakeApi(overrides: Partial<SpinApi> = {}, options: { antihero?: boolean } = {}) {
  const revealed: WheelId[] = [];
  const resultsFor = options.antihero ? { alignment: antiheroResult } : {};
  const api = {
    getCurrent: vi.fn(async () => none),
    start: vi.fn(async () => ok<StartResponse>({ outcome: "created", session: sessionWith([]) })),
    reveal: vi.fn(async (wheel: WheelId) => {
      if (!revealed.includes(wheel)) revealed.push(wheel);
      const all = revealed.length === WHEEL_IDS.length;
      const result = wheel === "alignment" && options.antihero ? antiheroResult : results[wheel];
      return ok<RevealResponse>({
        result,
        session: sessionWith(revealed, all && !options.antihero ? "completed" : "open", {
          pendingChoice: all && options.antihero,
          results: resultsFor,
        }),
      });
    }),
    complete: vi.fn(async () =>
      ok<SessionResponse>({
        session: sessionWith([...WHEEL_IDS], options.antihero ? "open" : "completed", {
          pendingChoice: options.antihero,
          results: resultsFor,
        }),
      })
    ),
    chooseAntiheroPath: vi.fn(async (path: "save" | "destroy") =>
      ok<SessionResponse>({
        session: sessionWith([...WHEEL_IDS], "completed", {
          results: resultsFor,
          character: { ...antihero, antiheroPath: path },
        }),
      })
    ),
  };
  Object.assign(api, overrides);
  return api as typeof api & SpinApi;
}

function fakeSound() {
  const calls: string[] = [];
  const sound = {
    setMuted: vi.fn(),
    setStyle: vi.fn(),
    unlock: vi.fn(() => void calls.push("unlock")),
    spin: vi.fn((_t: number[], final: boolean) => void calls.push(final ? "spin:final" : "spin")),
    land: vi.fn((final: boolean) => void calls.push(final ? "land:final" : "land")),
    choice: vi.fn(() => void calls.push("choice")),
    stopAll: vi.fn(() => void calls.push("stopAll")),
  } satisfies Sound;
  return { sound, calls };
}

async function renderSpin(
  api: SpinApi,
  options: {
    reducedMotion?: boolean;
    hasSessionCookie?: boolean;
    sound?: Sound;
    timings?: typeof TIMINGS;
  } = {}
) {
  const sound = options.sound ?? fakeSound().sound;
  const view = render(
    <SpinExperience
      wheels={wheels}
      api={api}
      reducedMotion={() => options.reducedMotion ?? true}
      hasSessionCookie={options.hasSessionCookie ?? false}
      timings={options.timings ?? TIMINGS}
      soundFactory={() => sound}
    />
  );
  await act(async () => {});
  return view;
}

const spinButton = () => screen.getByRole("button", { name: "Spin Your Destiny" });
const card = (id: string) => document.querySelector(`[data-wheel="${id}"]`) as HTMLElement;
const revealedIds = () =>
  [...document.querySelectorAll('[data-status="revealed"]')].map((el) =>
    el.getAttribute("data-wheel")
  );
// Whole sequences run on real timers through jsdom; under a parallel full-suite run they
// need more than the 5 s default, so the budget is explicit (assertions are unchanged).
vi.setConfig({ testTimeout: 20_000 });
const waitForCard = () =>
  waitFor(() => expect(screen.getByTestId("completed-character")).toBeInTheDocument(), {
    timeout: 10_000,
  });
const sleep = (ms: number) => act(async () => new Promise((r) => setTimeout(r, ms)));

beforeEach(() => {
  vi.stubGlobal("crypto", { ...crypto, randomUUID: () => "00000000-0000-4000-8000-000000000001" });
  // A returning player: the display name (ADR-036) is remembered on this device.
  window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, "Test Player");
});
afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe("one click runs the whole roulette", () => {
  it("first visit: no session lookup, one 'Spin Your Destiny' button, no wheel buttons", async () => {
    const api = fakeApi();
    await renderSpin(api);
    expect(api.getCurrent).not.toHaveBeenCalled();
    expect(spinButton()).toBeInTheDocument();
    expect(within(card("strength")).queryByRole("button")).toBeNull();
  });

  it("requires a valid display name before the first spin, then sends it (ADR-036)", async () => {
    window.localStorage.clear();
    const api = fakeApi();
    await renderSpin(api);
    const field = screen.getByLabelText("Your display name");
    expect(field).toHaveValue("");
    fireEvent.click(spinButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a display name");
    expect(field).toHaveFocus();
    expect(api.start).not.toHaveBeenCalled();

    fireEvent.change(field, { target: { value: "Admin" } });
    fireEvent.click(spinButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("isn't allowed");
    expect(api.start).not.toHaveBeenCalled();

    fireEvent.change(field, { target: { value: "  Night  Owl " } });
    fireEvent.click(spinButton());
    await waitFor(() => expect(api.start).toHaveBeenCalledWith(expect.any(String), "Night Owl"));
    expect(window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY)).toBe("Night Owl");
  });

  it("prefills the name remembered on this device", async () => {
    await renderSpin(fakeApi());
    expect(screen.getByLabelText("Your display name")).toHaveValue("Test Player");
  });

  it("one click reveals all 11 in order (alignment last) with reactions, then the card", async () => {
    const api = fakeApi();
    await renderSpin(api);
    fireEvent.click(spinButton());
    await waitForCard();
    expect(api.start).toHaveBeenCalledTimes(1);
    expect(api.reveal.mock.calls.map((c) => c[0])).toEqual([...REVEAL_ORDER]);
    for (const id of REVEAL_ORDER) {
      const lines = within(card(id)).getByTestId("wheel-result").querySelectorAll("p");
      expect(lines.length, id).toBeGreaterThanOrEqual(2); // value (+ detail) + reaction
    }
    await waitFor(() =>
      expect(screen.getByTestId("announcer")).toHaveTextContent(
        `Character complete: ${character.name}.`
      )
    );
    expect(document.activeElement?.textContent).toBe(character.name);
  });

  it("a double click starts one session and one sequence", async () => {
    const api = fakeApi();
    await renderSpin(api);
    const button = spinButton();
    fireEvent.click(button);
    fireEvent.click(button);
    await waitForCard();
    expect(api.start).toHaveBeenCalledTimes(1);
    expect(api.reveal).toHaveBeenCalledTimes(11);
    expect(new Set(api.reveal.mock.calls.map((c) => c[0])).size).toBe(11);
  });

  it("shows nothing for a wheel until the server answers, and waits for it", async () => {
    const held = deferred<ApiResult<RevealResponse>>();
    const real = fakeApi();
    const api = fakeApi({
      reveal: vi.fn((wheel: WheelId) => (wheel === "strength" ? held.promise : real.reveal(wheel))),
    });
    await renderSpin(api);
    fireEvent.click(spinButton());
    await waitFor(() => expect(api.reveal).toHaveBeenCalledWith("strength"));
    await sleep(30);
    expect(screen.queryByTestId("stage-result")).toBeNull();
    expect(revealedIds()).toEqual([]);
    expect(api.reveal).toHaveBeenCalledTimes(1);
    await act(async () =>
      held.resolve(ok({ result: results.strength, session: sessionWith(["strength"]) }))
    );
    await waitFor(() => expect(revealedIds()).toContain("strength"));
  });
});

describe("animation and sound", () => {
  it("each reel lands on the server value; sounds play, the final one distinct", async () => {
    const api = fakeApi();
    const { sound, calls } = fakeSound();
    await renderSpin(api, { reducedMotion: false, sound });
    fireEvent.click(spinButton());
    for (const id of REVEAL_ORDER) {
      const reel = await screen.findByTestId("reel", {}, { timeout: 10_000 });
      const items = [...reel.querySelectorAll("li")].map((li) => li.textContent);
      const r = results[id];
      const expected =
        r.kind === "stat" ? String(r.value) : r.kind === "trait" ? r.label : "Villain";
      expect(items.at(-1), id).toBe(expected);
      await act(async () => {}); // let the reel attach its animationend listener first
      await act(async () => {
        reel.querySelector("ul")!.dispatchEvent(new Event("animationend"));
      });
      await waitFor(() => expect(card(id)).toHaveAttribute("data-status", "revealed"));
    }
    await waitForCard();
    expect(calls[0]).toBe("unlock");
    expect(calls.filter((c) => c === "spin")).toHaveLength(10);
    expect(calls.filter((c) => c === "spin:final")).toHaveLength(1);
    expect(calls).toContain("land:final");
  });

  it("reduced motion: never mounts a reel, same order and results", async () => {
    const api = fakeApi();
    await renderSpin(api, { reducedMotion: true });
    const seen = vi.fn();
    const observer = new MutationObserver(() => {
      if (document.querySelector('[data-testid="reel"]')) seen();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    fireEvent.click(spinButton());
    await waitForCard();
    observer.disconnect();
    expect(seen).not.toHaveBeenCalled();
    expect(api.reveal.mock.calls.map((c) => c[0])).toEqual([...REVEAL_ORDER]);
  });

  it("works with no audio at all (unavailable or blocked)", async () => {
    const api = fakeApi();
    await renderSpin(api, { sound: createSound(() => null) });
    fireEvent.click(spinButton());
    await waitForCard();
    expect(api.reveal).toHaveBeenCalledTimes(11);
  });

  it("mute and sound style controls", async () => {
    const { sound } = fakeSound();
    await renderSpin(fakeApi(), { sound });
    const toggle = screen.getByRole("button", { name: "Sound" });
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    await waitFor(() => expect(sound.setMuted).toHaveBeenLastCalledWith(true));
    fireEvent.click(screen.getByRole("radio", { name: "Cinematic" }));
    await waitFor(() => expect(sound.setStyle).toHaveBeenLastCalledWith("cinematic"));
  });
});

describe("pause, skip, failure and resume", () => {
  it("Pause stops after the current result; Continue resumes to the end", async () => {
    const api = fakeApi();
    await renderSpin(api);
    fireEvent.click(spinButton());
    fireEvent.click(await screen.findByRole("button", { name: "Pause" }));
    await sleep(60);
    const count = api.reveal.mock.calls.length;
    await sleep(60);
    expect(api.reveal.mock.calls.length).toBe(count);
    expect(count).toBeLessThan(11);
    expect(screen.getByTestId("announcer")).toHaveTextContent("Paused.");
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitForCard();
    expect(api.reveal.mock.calls.map((c) => c[0])).toEqual([...REVEAL_ORDER]);
  });

  it("Skip to the end uses the complete endpoint once and shows everything", async () => {
    const api = fakeApi();
    await renderSpin(api);
    fireEvent.click(spinButton());
    await waitFor(() => expect(revealedIds().length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    await sleep(30);
    const skip = screen.getByRole("button", { name: "Skip to the end" });
    fireEvent.click(skip);
    fireEvent.click(skip);
    await waitForCard();
    expect(api.complete).toHaveBeenCalledTimes(1);
    expect(revealedIds()).toHaveLength(11);
  });

  it("'Create another character' starts a new session with the same name", async () => {
    const api = fakeApi();
    await renderSpin(api);
    fireEvent.click(spinButton());
    await waitFor(() => expect(revealedIds().length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    await sleep(30);
    fireEvent.click(screen.getByRole("button", { name: "Skip to the end" }));
    await waitForCard();
    fireEvent.click(screen.getByRole("button", { name: "Create another character" }));
    await waitFor(() => expect(api.start).toHaveBeenCalledTimes(2));
    expect(api.start).toHaveBeenLastCalledWith(expect.any(String), "Test Player");
  });

  it("a failed reveal shows an error, never a result, and Continue retries it", async () => {
    const real = fakeApi();
    let failSpeed = true;
    const api = fakeApi({
      reveal: vi.fn(async (wheel: WheelId) => {
        if (wheel === "speed" && failSpeed) {
          failSpeed = false;
          return { ok: false, error: { kind: "server", retryable: true } } as const;
        }
        return real.reveal(wheel);
      }),
    });
    await renderSpin(api);
    fireEvent.click(spinButton());
    await screen.findByRole("alert", {}, { timeout: 10_000 });
    expect(card("speed")).toHaveAttribute("data-status", "failed");
    expect(within(card("speed")).queryByTestId("wheel-result")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitForCard();
  });

  it("resumes an unfinished session: shows stored results, waits for Continue", async () => {
    const real = fakeApi();
    await real.reveal("strength");
    await real.reveal("speed");
    await real.reveal("intelligence");
    const api = fakeApi({
      getCurrent: vi.fn(async () =>
        ok({ session: sessionWith(["strength", "speed", "intelligence"]) })
      ),
      reveal: real.reveal,
    });
    real.reveal.mockClear();
    await renderSpin(api, { hasSessionCookie: true });
    expect(revealedIds().sort()).toEqual(["intelligence", "speed", "strength"]);
    await sleep(30);
    expect(real.reveal).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitForCard();
    expect(real.reveal.mock.calls[0]![0]).toBe("durability");
    expect(api.start).not.toHaveBeenCalled();
  });

  it("an expired session explains itself and offers a new spin", async () => {
    const api = fakeApi({
      getCurrent: vi.fn(async () => ({
        ok: false as const,
        error: { kind: "expired" as const, retryable: false },
      })),
    });
    await renderSpin(api, { hasSessionCookie: true });
    expect(spinButton()).toBeInTheDocument();
  });
});

describe("Antihero", () => {
  it("stops for the choice, records it once, then shows the card with the path", async () => {
    const api = fakeApi({}, { antihero: true });
    const { sound, calls } = fakeSound();
    await renderSpin(api, { sound });
    fireEvent.click(spinButton());
    const panel = await screen.findByTestId("antihero-choice", {}, { timeout: 10_000 });
    expect(screen.queryByTestId("completed-character")).toBeNull();
    expect(calls).toContain("choice");
    await waitFor(() =>
      expect(screen.getByTestId("announcer")).toHaveTextContent("Antihero. Choose a path")
    );
    expect(within(panel).getByRole("button", { name: "Save Mankind" })).toBeInTheDocument();
    const destroy = within(panel).getByRole("button", { name: "Destroy Mankind" });
    fireEvent.click(destroy);
    fireEvent.click(destroy);
    await waitForCard();
    expect(api.chooseAntiheroPath).toHaveBeenCalledTimes(1);
    expect(api.chooseAntiheroPath).toHaveBeenCalledWith("destroy");
    expect(screen.getByTestId("antihero-path")).toHaveTextContent("Chose to destroy mankind");
  });

  it("a pending choice is shown again after a refresh", async () => {
    const api = fakeApi(
      {
        getCurrent: vi.fn(async () =>
          ok({
            session: sessionWith([...WHEEL_IDS], "open", {
              pendingChoice: true,
              results: { alignment: antiheroResult },
            }),
          })
        ),
      },
      { antihero: true }
    );
    await renderSpin(api, { hasSessionCookie: true });
    expect(screen.getByTestId("antihero-choice")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
    expect(api.reveal).not.toHaveBeenCalled();
  });
});

describe("pacing and cleanup (audio and spin refinement)", () => {
  it("uses the chosen spin shapes: 2.6 s for stats and traits, 5 s for the final spin", async () => {
    const { spinShape, spinTicks } = await import("@/components/spin/roulette-stage");
    expect(spinShape("strength")).toEqual({ frames: 22, durationMs: 2600 });
    expect(spinShape("companion")).toEqual({ frames: 22, durationMs: 2600 });
    expect(spinShape("alignment")).toEqual({ frames: 30, durationMs: 5000 });
    expect(spinTicks("alignment")).toHaveLength(30);
    expect(spinTicks("alignment").at(-1)).toBeCloseTo(5000, 3);
  });

  it("Skip mid-spin finishes the spinning wheel at once and stops scheduled sound", async () => {
    const api = fakeApi();
    const { sound, calls } = fakeSound();
    await renderSpin(api, { reducedMotion: false, sound });
    fireEvent.click(spinButton());
    await screen.findByTestId("reel", {}, { timeout: 10_000 }); // strength is spinning
    fireEvent.click(screen.getByRole("button", { name: "Skip to the end" }));
    await waitForCard();
    expect(screen.queryByTestId("reel")).toBeNull();
    expect(api.complete).toHaveBeenCalledTimes(1);
    expect(revealedIds()).toHaveLength(11);
    expect(calls).toContain("stopAll");
  });

  it("holds on the stopped final reel for the beat, then reveals", async () => {
    const api = fakeApi();
    await renderSpin(api, { reducedMotion: false, timings: { ...TIMINGS, finalBeatMs: 400 } });
    fireEvent.click(spinButton());
    for (const id of REVEAL_ORDER) {
      const reel = await screen.findByTestId("reel", {}, { timeout: 10_000 });
      await act(async () => {}); // let the reel attach its animationend listener first
      await act(async () => {
        reel.querySelector("ul")!.dispatchEvent(new Event("animationend"));
      });
      if (id === "alignment") {
        // The reel has stopped, but the reveal waits for the beat.
        await sleep(150);
        expect(card("alignment")).toHaveAttribute("data-status", "spinning");
      }
      await waitFor(() => expect(card(id)).toHaveAttribute("data-status", "revealed"));
    }
    await waitForCard();
  });

  it("leaving the page stops any scheduled sound", async () => {
    const { sound } = fakeSound();
    const view = await renderSpin(fakeApi(), { sound });
    view.unmount();
    expect(sound.stopAll).toHaveBeenCalled();
  });
});

describe("advertising (Phase 9)", () => {
  it("the game completes normally with ads disabled, and no ad slot or ad script appears", async () => {
    const api = fakeApi();
    await renderSpin(api);
    fireEvent.click(spinButton());
    await waitForCard();
    expect(screen.queryByTestId("ad-slot")).toBeNull();
    expect(document.querySelectorAll("script[src]")).toHaveLength(0);
  });
});

describe("battle arena callout banner", () => {
  it("renders battle arena link for villain to /arena?villainId=...", async () => {
    const api = fakeApi();
    await renderSpin(api);
    fireEvent.click(spinButton());
    await waitForCard();
    expect(
      screen.getByText("Do you want to test your character and see if Villains win?")
    ).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /Test in Battle Arena/i });
    expect(link).toHaveAttribute("href", expect.stringContaining("/arena?villainId="));
  });

  it("renders dual mankind support/destroy choices for antihero", async () => {
    const api = fakeApi({}, { antihero: true });
    await renderSpin(api);
    fireEvent.click(spinButton());
    const panel = await screen.findByTestId("antihero-choice", {}, { timeout: 10_000 });
    fireEvent.click(within(panel).getByRole("button", { name: "Save Mankind" }));
    await waitForCard();
    expect(
      screen.getByText("Do you want to support Mankind or destroy Mankind?")
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Support Mankind/i })).toHaveAttribute(
      "href",
      expect.stringContaining("/arena?heroId=")
    );
    expect(screen.getByRole("link", { name: /Destroy Mankind/i })).toHaveAttribute(
      "href",
      expect.stringContaining("/arena?villainId=")
    );
  });
});
