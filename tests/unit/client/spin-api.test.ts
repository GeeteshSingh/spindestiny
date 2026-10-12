// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { createSpinApi } from "@/lib/client/spin-api";

const session = { status: "open", wheels: [], revealedCount: 0, totalWheels: 11 };

function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function setup(responses: Array<Response | Error | "hang">) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const next = responses.shift();
    if (next === undefined) throw new Error("no more responses");
    if (next === "hang") {
      return new Promise<Response>((_, reject) =>
        init.signal?.addEventListener("abort", () =>
          reject(new DOMException("aborted", "AbortError"))
        )
      );
    }
    if (next instanceof Error) throw next;
    return next;
  });
  const api = createSpinApi({
    fetchImpl: fetchImpl as unknown as typeof fetch,
    timeoutMs: 20,
    maxAttempts: 3,
    sleep: async () => {},
  });
  return { api, calls };
}

const key = "0f8b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d";

describe("start", () => {
  it("POSTs to /api/sessions with the key only in the Idempotency-Key header", async () => {
    const { api, calls } = setup([json(201, { outcome: "created", session })]);
    const result = await api.start(key, "Test Player");
    expect(result).toEqual({ ok: true, data: { outcome: "created", session } });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("/api/sessions");
    expect(calls[0]!.url).not.toContain(key);
    expect(calls[0]!.init.method).toBe("POST");
    expect((calls[0]!.init.headers as Record<string, string>)["Idempotency-Key"]).toBe(key);
    expect(calls[0]!.init.body).toBe(JSON.stringify({ playerName: "Test Player" }));
    expect(calls[0]!.init.credentials).toBe("same-origin");
  });

  it("retries a lost response with the exact same key", async () => {
    const { api, calls } = setup([
      new TypeError("Failed to fetch"),
      "hang",
      json(200, { outcome: "replayed", session }),
    ]);
    const result = await api.start(key, "Test Player");
    expect(result.ok).toBe(true);
    expect(calls).toHaveLength(3);
    for (const call of calls) {
      expect((call.init.headers as Record<string, string>)["Idempotency-Key"]).toBe(key);
    }
  });

  it("retries 5xx but gives up after maxAttempts with a retryable error", async () => {
    const { api, calls } = setup([json(500, {}), json(503, {}), json(502, {})]);
    const result = await api.start(key, "Test Player");
    expect(calls).toHaveLength(3);
    expect(result).toMatchObject({ ok: false, error: { kind: "server", retryable: true } });
  });

  it.each([
    [400, { error: { code: "invalid_request" } }, "invalid"],
    [403, { error: { code: "forbidden" } }, "invalid"],
  ])("does not retry %i", async (status, body, kind) => {
    const { api, calls } = setup([json(status, body)]);
    const result = await api.start(key, "Test Player");
    expect(calls).toHaveLength(1);
    expect(result).toMatchObject({ ok: false, error: { kind, retryable: false } });
  });

  it("reports 429 with Retry-After and does not retry", async () => {
    const { api, calls } = setup([
      json(429, { error: { code: "rate_limited" } }, { "Retry-After": "42" }),
    ]);
    const result = await api.start(key, "Test Player");
    expect(calls).toHaveLength(1);
    expect(result).toMatchObject({
      ok: false,
      error: { kind: "rate_limited", retryAfterSeconds: 42, retryable: true },
    });
  });

  it("treats a timeout on every attempt as a retryable timeout", async () => {
    const { api, calls } = setup(["hang", "hang", "hang"]);
    const result = await api.start(key, "Test Player");
    expect(calls).toHaveLength(3);
    expect(result).toMatchObject({ ok: false, error: { kind: "timeout", retryable: true } });
  });
});

describe("unexpected failures", () => {
  it("never rejects, even if fetch throws something unexpected", async () => {
    const api = createSpinApi({
      fetchImpl: (() => {
        throw "not an Error";
      }) as unknown as typeof fetch,
      timeoutMs: 20,
      maxAttempts: 2,
      sleep: async () => {},
    });
    await expect(api.reveal("luck")).resolves.toMatchObject({
      ok: false,
      error: { kind: "network" },
    });
  });
});

describe("getCurrent", () => {
  it("maps 200, 404 and 410", async () => {
    expect(await setup([json(200, { session })]).api.getCurrent()).toEqual({
      ok: true,
      data: { session },
    });
    expect(
      await setup([json(404, { error: { code: "no_session" } })]).api.getCurrent()
    ).toMatchObject({ ok: false, error: { kind: "no_session" } });
    expect(
      await setup([json(410, { error: { code: "session_expired" } })]).api.getCurrent()
    ).toMatchObject({ ok: false, error: { kind: "expired" } });
  });

  it("uses GET without a body or idempotency key", async () => {
    const { api, calls } = setup([json(200, { session })]);
    await api.getCurrent();
    expect(calls[0]!.url).toBe("/api/sessions/current");
    expect(calls[0]!.init.method).toBe("GET");
    expect(calls[0]!.init.headers).not.toHaveProperty("Idempotency-Key");
  });
});

describe("reveal and complete", () => {
  it("sends only the wheel id", async () => {
    const result = { wheel: "luck", kind: "stat", value: 9, band: "feeble" };
    const { api, calls } = setup([json(200, { result, session })]);
    expect(await api.reveal("luck")).toEqual({ ok: true, data: { result, session } });
    expect(calls[0]!.url).toBe("/api/sessions/current/reveals");
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ wheel: "luck" });
  });

  it("retries a reveal whose response was lost (the server returns the committed result)", async () => {
    const result = { wheel: "luck", kind: "stat", value: 9, band: "feeble" };
    const { api, calls } = setup(["hang", json(200, { result, session })]);
    expect(await api.reveal("luck")).toEqual({ ok: true, data: { result, session } });
    expect(calls).toHaveLength(2);
  });

  it("does not retry 404 or 410", async () => {
    const lost = setup([json(404, { error: { code: "no_session" } })]);
    expect(await lost.api.reveal("luck")).toMatchObject({
      ok: false,
      error: { kind: "no_session" },
    });
    expect(lost.calls).toHaveLength(1);
    const expired = setup([json(410, { error: { code: "session_expired" } })]);
    expect(await expired.api.complete()).toMatchObject({ ok: false, error: { kind: "expired" } });
    expect(expired.calls).toHaveLength(1);
  });

  it("treats a malformed success body as a server error", async () => {
    const bad = () => new Response("not json", { status: 200 });
    const { api, calls } = setup([bad(), bad(), bad()]);
    expect(await api.reveal("luck")).toMatchObject({ ok: false, error: { kind: "server" } });
    expect(calls).toHaveLength(3);
  });
});
