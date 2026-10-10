import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { wheelPresentation } from "@/components/spin/presentation";
import { SpinExperience } from "@/components/spin/spin-experience";
import type {
  ApiResult,
  RevealResponse,
  SessionResponse,
  SpinApi,
  StartResponse,
  WheelId,
} from "@/lib/client/spin-api";
import { WHEEL_IDS } from "@/lib/client/spin-state";
import { character, deferred, results, sessionWith } from "../../helpers/spin-fixtures";

const wheels = wheelPresentation();
const ok = <T,>(data: T): ApiResult<T> => ({ ok: true, data });
const none: ApiResult<SessionResponse> = {
  ok: false,
  error: { kind: "no_session", retryable: false },
};

function fakeApi(overrides: Partial<SpinApi> = {}) {
  const revealed = new Set<WheelId>();
  const api = {
    getCurrent: vi.fn(async () => none),
    start: vi.fn(async () => ok<StartResponse>({ outcome: "created", session: sessionWith([]) })),
    reveal: vi.fn(async (wheel: WheelId) => {
      revealed.add(wheel);
      const all = revealed.size === WHEEL_IDS.length;
      return ok<RevealResponse>({
        result: results[wheel],
        session: sessionWith([...revealed], all ? "completed" : "open"),
      });
    }),
    complete: vi.fn(async () =>
      ok<SessionResponse>({ session: sessionWith([...WHEEL_IDS], "completed") })
    ),
    ...overrides,
  };
  return api as typeof api & SpinApi;
}

async function renderSpin(api: SpinApi, reducedMotion = true, hasSessionCookie = true) {
  render(
    <SpinExperience
      wheels={wheels}
      api={api}
      reducedMotion={() => reducedMotion}
      hasSessionCookie={hasSessionCookie}
    />
  );
  await act(async () => {});
}

const wheelCard = (id: string) => document.querySelector(`[data-wheel="${id}"]`) as HTMLElement;
const spinButton = (label: RegExp) => screen.getByRole("button", { name: label });

async function startSession() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Start a new character" }));
  });
}

let storageWrites: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  storageWrites = vi.spyOn(Storage.prototype, "setItem");
});
afterEach(() => {
  expect(storageWrites).not.toHaveBeenCalled();
});

describe("starting a session", () => {
  it("skips the session lookup when there is no session cookie (no 404 on first visit)", async () => {
    const api = fakeApi();
    await renderSpin(api, true, false);
    expect(api.getCurrent).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Start a new character" })).toBeEnabled();
  });

  it("shows the start action when there is no session, with wheels disabled", async () => {
    const api = fakeApi();
    await renderSpin(api);
    expect(api.getCurrent).toHaveBeenCalledTimes(1);
    expect(spinButton(/^Spin strength$/)).toBeDisabled();
  });

  it("creates the key with crypto.randomUUID, sends it once per double click, and enables the wheels", async () => {
    const pending = deferred<ApiResult<StartResponse>>();
    const api = fakeApi({ start: vi.fn(() => pending.promise) });
    const uuid = vi.spyOn(crypto, "randomUUID");
    await renderSpin(api);
    const button = screen.getByRole("button", { name: "Start a new character" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(api.start).toHaveBeenCalledTimes(1);
    expect(api.start).toHaveBeenCalledWith(uuid.mock.results[0]!.value);
    await act(async () => pending.resolve(ok({ outcome: "created", session: sessionWith([]) })));
    expect(spinButton(/^Spin strength$/)).toBeEnabled();
    expect(document.activeElement).toBe(spinButton(/^Spin alignment$/));
    expect(window.location.href).not.toContain(String(uuid.mock.results[0]!.value));
  });

  it("reuses the same key when retrying a failed start, and a new key for the next character", async () => {
    const start = vi
      .fn<SpinApi["start"]>()
      .mockResolvedValueOnce({ ok: false, error: { kind: "timeout", retryable: true } })
      .mockResolvedValueOnce(
        ok({ outcome: "replayed", session: sessionWith([...WHEEL_IDS], "completed") })
      )
      .mockResolvedValueOnce(ok({ outcome: "created", session: sessionWith([]) }));
    const api = fakeApi({ start });
    await renderSpin(api);
    await startSession();
    expect(screen.getByRole("alert")).toHaveTextContent(/Connection problem/);
    await startSession();
    expect(start.mock.calls[1]![0]).toBe(start.mock.calls[0]![0]);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Create another character" }));
    });
    expect(start.mock.calls[2]![0]).not.toBe(start.mock.calls[0]![0]);
  });

  it("resumes an existing session on load instead of starting a new one", async () => {
    const api = fakeApi({ getCurrent: vi.fn(async () => ok({ session: sessionWith(["luck"]) })) });
    await renderSpin(api);
    expect(api.start).not.toHaveBeenCalled();
    expect(within(wheelCard("luck")).getByTestId("wheel-result")).toHaveTextContent("9");
    expect(screen.getByText(/of 11 wheels spun/)).toHaveTextContent("1 of 11");
  });

  it("explains an expired session and offers a new one", async () => {
    const api = fakeApi({
      getCurrent: vi.fn(
        async () => ({ ok: false, error: { kind: "expired", retryable: false } }) as const
      ),
    });
    await renderSpin(api);
    expect(screen.getByRole("button", { name: "Start a new character" })).toBeEnabled();
  });
});

describe("revealing a wheel", () => {
  it("sends one request per double click and shows nothing until the server answers", async () => {
    const pending = deferred<ApiResult<RevealResponse>>();
    const api = fakeApi({ reveal: vi.fn(() => pending.promise) });
    await renderSpin(api);
    await startSession();
    fireEvent.click(spinButton(/^Spin strength$/));
    fireEvent.click(spinButton(/^Spinning strength$/));
    expect(api.reveal).toHaveBeenCalledTimes(1);
    const card = wheelCard("strength");
    expect(card.dataset.status).toBe("pending");
    expect(within(card).queryByTestId("reel")).toBeNull();
    expect(within(card).queryByTestId("wheel-result")).toBeNull();
    expect(spinButton(/^Spinning strength$/)).toHaveAttribute("aria-busy", "true");
    expect(screen.getByTestId("announcer")).toHaveTextContent("Spinning Strength…");
    await act(async () =>
      pending.resolve(ok({ result: results.strength, session: sessionWith(["strength"]) }))
    );
    expect(within(card).getByTestId("wheel-result")).toHaveTextContent("72");
  });

  it("animates only after the server responds, ends on the exact server value, then shows it", async () => {
    const pending = deferred<ApiResult<RevealResponse>>();
    const api = fakeApi({ reveal: vi.fn(() => pending.promise) });
    await renderSpin(api, false);
    await startSession();
    fireEvent.click(spinButton(/^Spin luck$/));
    const card = wheelCard("luck");
    expect(within(card).queryByTestId("reel")).toBeNull();
    await act(async () =>
      pending.resolve(ok({ result: results.luck, session: sessionWith(["luck"]) }))
    );
    const reel = within(card).getByTestId("reel");
    const frames = within(reel).getAllByRole("listitem", { hidden: true });
    expect(frames.at(-1)).toHaveTextContent("9");
    expect(within(card).queryByTestId("wheel-result")).toBeNull();
    expect(screen.getByText(/of 11 wheels spun/)).toHaveTextContent("0 of 11");
    await act(async () => {
      fireEvent.animationEnd(reel.querySelector("ul")!);
    });
    expect(within(card).getByTestId("wheel-result")).toHaveTextContent("9");
    expect(screen.getByTestId("announcer")).toHaveTextContent("Luck: 9.");
  });

  it("finishes a stalled animation via the bounded fallback timer", async () => {
    vi.useFakeTimers();
    try {
      const api = fakeApi();
      await renderSpin(api, false);
      await startSession();
      await act(async () => {
        fireEvent.click(spinButton(/^Spin luck$/));
      });
      expect(within(wheelCard("luck")).getByTestId("reel")).toBeTruthy();
      await act(async () => {
        vi.advanceTimersByTime(1700);
      });
      expect(within(wheelCard("luck")).getByTestId("wheel-result")).toHaveTextContent("9");
    } finally {
      vi.useRealTimers();
    }
  });

  it("with reduced motion, never mounts the reel", async () => {
    const api = fakeApi();
    await renderSpin(api, true);
    await startSession();
    await act(async () => {
      fireEvent.click(spinButton(/^Spin luck$/));
    });
    expect(document.querySelector("[data-testid=reel]")).toBeNull();
    expect(within(wheelCard("luck")).getByTestId("wheel-result")).toHaveTextContent("9");
  });

  it("keeps independent wheels correct when responses arrive out of order", async () => {
    const luck = deferred<ApiResult<RevealResponse>>();
    const power = deferred<ApiResult<RevealResponse>>();
    const api = fakeApi({
      reveal: vi.fn((wheel: WheelId) => (wheel === "luck" ? luck.promise : power.promise)),
    });
    await renderSpin(api);
    await startSession();
    fireEvent.click(spinButton(/^Spin luck$/));
    fireEvent.click(spinButton(/^Spin primary power$/));
    await act(async () =>
      power.resolve(ok({ result: results.power, session: sessionWith(["luck", "power"]) }))
    );
    expect(wheelCard("luck").dataset.status).toBe("pending");
    await act(async () =>
      luck.resolve(ok({ result: results.luck, session: sessionWith(["luck"]) }))
    );
    expect(within(wheelCard("luck")).getByTestId("wheel-result")).toHaveTextContent("9");
    expect(within(wheelCard("power")).getByTestId("wheel-result")).toHaveTextContent("Stormcall");
  });

  it("a failed reveal shows an error and a retry, and never a result", async () => {
    const reveal = vi
      .fn<SpinApi["reveal"]>()
      .mockResolvedValueOnce({ ok: false, error: { kind: "server", retryable: true, status: 500 } })
      .mockResolvedValueOnce(ok({ result: results.speed, session: sessionWith(["speed"]) }));
    const api = fakeApi({ reveal });
    await renderSpin(api);
    await startSession();
    await act(async () => {
      fireEvent.click(spinButton(/^Spin speed$/));
    });
    const card = wheelCard("speed");
    expect(card.dataset.status).toBe("failed");
    expect(within(card).getByRole("alert")).toHaveTextContent(/Something went wrong/);
    expect(within(card).queryByTestId("wheel-result")).toBeNull();
    await act(async () => {
      fireEvent.click(spinButton(/^Retry speed$/));
    });
    expect(within(card).getByTestId("wheel-result")).toHaveTextContent("58");
  });

  it("a lost session resets the board and offers a new start", async () => {
    const api = fakeApi({
      reveal: vi.fn(
        async () => ({ ok: false, error: { kind: "expired", retryable: false } }) as const
      ),
    });
    await renderSpin(api);
    await startSession();
    await act(async () => {
      fireEvent.click(spinButton(/^Spin speed$/));
    });
    expect(screen.getByText(/7-day window has ended/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Start a new character" })).toBeEnabled();
  });
});

describe("completion", () => {
  it("shows the server character only after the server confirms completion, and focuses it", async () => {
    const api = fakeApi();
    await renderSpin(api);
    await startSession();
    for (const id of WHEEL_IDS.slice(0, 10)) {
      await act(async () => {
        fireEvent.click(wheelCard(id).querySelector("button")!);
      });
    }
    expect(screen.queryByTestId("completed-character")).toBeNull();
    await act(async () => {
      fireEvent.click(spinButton(/^Spin companion$/));
    });
    const card = screen.getByTestId("completed-character");
    expect(within(card).getByRole("heading", { name: character.name })).toBe(
      document.activeElement
    );
    expect(card).toHaveTextContent("Uncommon");
    expect(card).toHaveTextContent("338");
    expect(screen.getByTestId("announcer")).toHaveTextContent(
      `Character complete: ${character.name}. uncommon, score 338.`
    );
  });

  it("reveal all remaining uses the complete endpoint once", async () => {
    const api = fakeApi();
    await renderSpin(api);
    await startSession();
    const button = screen.getByRole("button", { name: "Reveal all remaining" });
    await act(async () => {
      fireEvent.click(button);
      fireEvent.click(button);
    });
    expect(api.complete).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("completed-character")).toBeTruthy();
  });

  it("restores a completed character after a refresh with identical details", async () => {
    const api = fakeApi({
      getCurrent: vi.fn(async () => ok({ session: sessionWith([...WHEEL_IDS], "completed") })),
    });
    await renderSpin(api);
    const card = screen.getByTestId("completed-character");
    expect(card).toHaveTextContent(character.name);
    expect(card).toHaveTextContent("338");
    expect(card).toHaveTextContent("Stormcall");
    expect(api.start).not.toHaveBeenCalled();
  });
});
