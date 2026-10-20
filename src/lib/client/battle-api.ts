import type { PublicCharacter } from "@/lib/characters/public-view";
import type { PersistedBattleSummary, PublicBattleView } from "@/lib/battles/repository";
import type { EligibleFightersResult } from "@/lib/battles/service";

export type { PublicCharacter, PersistedBattleSummary, PublicBattleView, EligibleFightersResult };

export type BattleApiErrorKind =
  | "network"
  | "timeout"
  | "server"
  | "rate_limited"
  | "not_found"
  | "conflict"
  | "invalid";

export type BattleApiError = {
  kind: BattleApiErrorKind;
  message?: string;
  retryable: boolean;
  status?: number;
  retryAfterSeconds?: number;
};

export type BattleApiResult<T> = { ok: true; data: T } | { ok: false; error: BattleApiError };

type Options = {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxAttempts?: number;
  sleep?: (ms: number) => Promise<void>;
};

class AttemptError extends Error {
  constructor(readonly apiError: BattleApiError) {
    super(apiError.kind);
  }
}

function errorForStatus(status: number, retryAfter: string | null, message?: string): BattleApiError {
  if (status === 404) return { kind: "not_found", retryable: false, status, message };
  if (status === 409) return { kind: "conflict", retryable: false, status, message };
  if (status === 429) {
    const seconds = Number(retryAfter);
    return {
      kind: "rate_limited",
      retryable: true,
      status,
      message,
      retryAfterSeconds: Number.isFinite(seconds) && seconds > 0 ? seconds : undefined,
    };
  }
  if (status >= 500) return { kind: "server", retryable: true, status, message };
  return { kind: "invalid", retryable: false, status, message };
}

export function createBattleApi({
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

    let parsedBody: unknown;
    try {
      parsedBody = await response.json();
    } catch {
      if (!response.ok) {
        throw new AttemptError(errorForStatus(response.status, response.headers.get("Retry-After")));
      }
      throw new AttemptError({ kind: "server", retryable: true, status: response.status });
    }

    if (!response.ok) {
      const errMsg =
        typeof parsedBody === "object" &&
        parsedBody !== null &&
        "error" in parsedBody &&
        typeof (parsedBody as { error?: { message?: string } }).error?.message === "string"
          ? (parsedBody as { error: { message: string } }).error.message
          : undefined;
      throw new AttemptError(errorForStatus(response.status, response.headers.get("Retry-After"), errMsg));
    }

    return parsedBody as T;
  }

  async function request<T>(url: string, init: RequestInit): Promise<BattleApiResult<T>> {
    let last: BattleApiError = { kind: "network", retryable: true };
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
    listEligibleCharacters: (alignment: "HERO" | "VILLAIN", cursor?: string, limit?: number) => {
      const params = new URLSearchParams({ alignment });
      if (cursor) params.set("cursor", cursor);
      if (limit) params.set("limit", String(limit));
      return request<EligibleFightersResult>(`/api/battles/eligible-characters?${params.toString()}`, {
        method: "GET",
        headers: {},
      });
    },

    createBattle: (heroCharacterId: string, villainCharacterId: string, idempotencyKey?: string | null) => {
      const headers: Record<string, string> = { ...jsonHeaders };
      if (idempotencyKey) {
        headers["Idempotency-Key"] = idempotencyKey;
      }
      return request<PersistedBattleSummary>("/api/battles", {
        method: "POST",
        headers,
        body: JSON.stringify({
          heroCharacterId,
          villainCharacterId,
          ...(idempotencyKey ? { idempotencyKey } : {}),
        }),
      });
    },

    getBattle: (publicId: string) => {
      return request<PublicBattleView>(`/api/battles/${publicId}`, {
        method: "GET",
        headers: {},
      });
    },
  };
}

export type BattleApi = ReturnType<typeof createBattleApi>;

export const defaultBattleApi = createBattleApi();
