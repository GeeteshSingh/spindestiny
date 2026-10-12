import type { PublicCharacter } from "@/lib/characters/public-view";
import { attributionHeader } from "./analytics";
import type { SessionView, WheelId, WheelResult } from "@/lib/sessions/view";

/**
 * Browser client for the Phase 3 session API (docs/API.md).
 *
 * Retries only failures where the request may not have reached the server or the
 * response was lost (network error, timeout, 5xx). Every endpoint used here is
 * idempotent on the server: a retried start with the same Idempotency-Key replays the
 * same session, and a retried reveal returns the already-committed result.
 */

export type { PublicCharacter, SessionView, WheelId, WheelResult };

export type ApiErrorKind =
  | "network"
  | "timeout"
  | "server"
  | "rate_limited"
  | "no_session"
  | "expired"
  | "conflict"
  | "invalid";

export type ApiError = {
  kind: ApiErrorKind;
  retryable: boolean;
  status?: number;
  retryAfterSeconds?: number;
};

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

export type StartResponse = { outcome: "created" | "resumed" | "replayed"; session: SessionView };
export type RevealResponse = { result: WheelResult; session: SessionView };
export type SessionResponse = { session: SessionView };

type Options = {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxAttempts?: number;
  sleep?: (ms: number) => Promise<void>;
};

class AttemptError extends Error {
  constructor(readonly apiError: ApiError) {
    super(apiError.kind);
  }
}

function errorForStatus(status: number, retryAfter: string | null): ApiError {
  if (status === 404) return { kind: "no_session", retryable: false, status };
  if (status === 410) return { kind: "expired", retryable: false, status };
  // Out-of-order reveal or a locked/unavailable Antihero choice: never retried.
  if (status === 409) return { kind: "conflict", retryable: false, status };
  if (status === 429) {
    const seconds = Number(retryAfter);
    return {
      kind: "rate_limited",
      retryable: true,
      status,
      retryAfterSeconds: Number.isFinite(seconds) && seconds > 0 ? seconds : undefined,
    };
  }
  if (status >= 500) return { kind: "server", retryable: true, status };
  return { kind: "invalid", retryable: false, status };
}

export function createSpinApi({
  fetchImpl = (...args) => fetch(...args),
  timeoutMs = 10_000,
  maxAttempts = 3,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}: Options = {}) {
  async function attempt<T>(url: string, init: RequestInit): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      response = await fetchImpl(url, {
        ...init,
        credentials: "same-origin",
        cache: "no-store",
        signal: controller.signal,
      });
    } catch {
      throw new AttemptError(
        controller.signal.aborted
          ? { kind: "timeout", retryable: true }
          : { kind: "network", retryable: true }
      );
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok) {
      throw new AttemptError(errorForStatus(response.status, response.headers.get("Retry-After")));
    }
    try {
      return (await response.json()) as T;
    } catch {
      throw new AttemptError({ kind: "server", retryable: true, status: response.status });
    }
  }

  async function request<T>(url: string, init: RequestInit): Promise<ApiResult<T>> {
    let last: ApiError = { kind: "network", retryable: true };
    for (let i = 0; i < maxAttempts; i++) {
      if (i > 0) await sleep(300 * 3 ** (i - 1));
      try {
        return { ok: true, data: await attempt<T>(url, init) };
      } catch (error) {
        last =
          error instanceof AttemptError ? error.apiError : { kind: "network", retryable: true };
        // Only transport failures and 5xx are worth repeating automatically.
        if (!["network", "timeout", "server"].includes(last.kind)) break;
      }
    }
    return { ok: false, error: last };
  }

  const jsonHeaders = { "Content-Type": "application/json" };

  return {
    getCurrent: () =>
      request<SessionResponse>("/api/sessions/current", { method: "GET", headers: {} }),
    /** `idempotencyKey` must come from crypto.randomUUID() and live in memory only. */
    start: (idempotencyKey: string, playerName: string) => {
      // Owner analytics (ADR-035): where this visit came from; null when analytics is off.
      const attribution = attributionHeader();
      return request<StartResponse>("/api/sessions", {
        method: "POST",
        headers: {
          "Idempotency-Key": idempotencyKey,
          ...jsonHeaders,
          ...(attribution ? { "X-SD-Attribution": attribution } : {}),
        },
        body: JSON.stringify({ playerName }),
      });
    },
    reveal: (wheel: WheelId) =>
      request<RevealResponse>("/api/sessions/current/reveals", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ wheel }),
      }),
    complete: () =>
      request<SessionResponse>("/api/sessions/current/complete", { method: "POST", headers: {} }),
    /** Permanent Antihero choice (ADR-026); repeating the same path is idempotent. */
    chooseAntiheroPath: (path: "save" | "destroy") =>
      request<SessionResponse>("/api/sessions/current/antihero-path", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ path }),
      }),
  };
}

export type SpinApi = ReturnType<typeof createSpinApi>;
