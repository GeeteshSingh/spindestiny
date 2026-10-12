import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useSpinSession } from "@/components/spin/use-spin-session";
import type { ApiResult, RevealResponse, SpinApi, StartResponse } from "@/lib/client/spin-api";
import { deferred, results, sessionWith } from "../../helpers/spin-fixtures";

function api(overrides: Partial<SpinApi> = {}) {
  return {
    getCurrent: vi.fn(async () => ({ ok: true, data: { session: sessionWith([]) } }) as const),
    start: vi.fn(
      async () =>
        ({
          ok: true,
          data: { outcome: "created", session: sessionWith([]) },
        }) as ApiResult<StartResponse>
    ),
    reveal: vi.fn(
      async () =>
        ({
          ok: true,
          data: { result: results.luck, session: sessionWith(["luck"]) },
        }) as ApiResult<RevealResponse>
    ),
    complete: vi.fn(),
    ...overrides,
  } as unknown as SpinApi & Record<keyof SpinApi, ReturnType<typeof vi.fn>>;
}

describe("useSpinSession de-duplicates calls made in the same tick (before any re-render)", () => {
  it("sends one reveal request for two immediate calls", async () => {
    const pending = deferred<ApiResult<RevealResponse>>();
    const client = api({ reveal: vi.fn(() => pending.promise) });
    const { result } = renderHook(() => useSpinSession(client, { reducedMotion: () => true }));
    await act(async () => {});
    act(() => {
      void result.current.reveal("luck");
      void result.current.reveal("luck");
    });
    expect(client.reveal).toHaveBeenCalledTimes(1);
    await act(async () =>
      pending.resolve({ ok: true, data: { result: results.luck, session: sessionWith(["luck"]) } })
    );
  });

  it("sends one start request for two immediate calls", async () => {
    const pending = deferred<ApiResult<StartResponse>>();
    const client = api({ start: vi.fn(() => pending.promise) });
    const { result } = renderHook(() =>
      useSpinSession(client, { reducedMotion: () => true, hasSessionCookie: false })
    );
    act(() => {
      void result.current.start("Test Player");
      void result.current.start("Test Player");
    });
    expect(client.start).toHaveBeenCalledTimes(1);
    await act(async () =>
      pending.resolve({ ok: true, data: { outcome: "created", session: sessionWith([]) } })
    );
  });

  it("reports a clear error instead of throwing when crypto.randomUUID is unavailable", async () => {
    const client = api();
    vi.spyOn(crypto, "randomUUID").mockImplementation(() => {
      throw new TypeError("randomUUID is not a function");
    });
    const { result } = renderHook(() =>
      useSpinSession(client, { reducedMotion: () => true, hasSessionCookie: false })
    );
    await act(async () => {
      await result.current.start("Test Player");
    });
    expect(client.start).not.toHaveBeenCalled();
    expect(result.current.state.phase).toBe("no-session");
    expect(result.current.state.notice?.message).toMatch(/browser/);
  });
});
