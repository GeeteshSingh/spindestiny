// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { createBattleApi } from "@/lib/client/battle-api";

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
  const api = createBattleApi({
    fetchImpl: fetchImpl as unknown as typeof fetch,
    timeoutMs: 20,
    maxAttempts: 3,
    sleep: async () => {},
  });
  return { api, calls };
}

describe("battle-api listEligibleCharacters", () => {
  it("queries /api/battles/eligible-characters with alignment, cursor and limit", async () => {
    const mockData = { characters: [], nextCursor: null };
    const { api, calls } = setup([json(200, mockData)]);
    const result = await api.listEligibleCharacters("HERO", "0000000000aa", 10);
    expect(result).toEqual({ ok: true, data: mockData });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe(
      "/api/battles/eligible-characters?alignment=HERO&cursor=0000000000aa&limit=10"
    );
    expect(calls[0]!.init.method).toBe("GET");
  });
});

describe("battle-api createBattle", () => {
  const heroId = "000000000001";
  const villainId = "000000000002";
  const idempotencyKey = "11111111-2222-3333-4444-555555555555";

  it("POSTs to /api/battles with Idempotency-Key header and payload", async () => {
    const mockSummary = {
      battleId: "0000000000bb",
      combatStatus: "COMPLETED",
      rulesVersion: "battle-v1",
      winner: { characterId: heroId, side: "HERO", victoryReason: "KO" },
      roundCount: 3,
      eventCount: 7,
      narrationStatus: "PENDING",
      shareUrl: `/battles/0000000000bb`,
      createdAt: "2026-10-20T12:00:00.000Z",
    };
    const { api, calls } = setup([json(201, mockSummary)]);
    const result = await api.createBattle(heroId, villainId, idempotencyKey);
    expect(result).toEqual({ ok: true, data: mockSummary });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("/api/battles");
    expect(calls[0]!.init.method).toBe("POST");
    expect((calls[0]!.init.headers as Record<string, string>)["Idempotency-Key"]).toBe(idempotencyKey);
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({
      heroCharacterId: heroId,
      villainCharacterId: villainId,
      idempotencyKey,
    });
  });

  it("retries 5xx server errors and eventually fails if exhausted", async () => {
    const { api, calls } = setup([json(500, {}), json(503, {}), json(502, {})]);
    const result = await api.createBattle(heroId, villainId);
    expect(calls).toHaveLength(3);
    expect(result).toMatchObject({ ok: false, error: { kind: "server", retryable: true } });
  });

  it("does not retry 400 or 409 and extracts message", async () => {
    const { api: apiConflict, calls: callsConflict } = setup([
      json(409, { error: { code: "conflict", message: "Idempotency key reuse conflict" } }),
    ]);
    const resultConflict = await apiConflict.createBattle(heroId, villainId, idempotencyKey);
    expect(callsConflict).toHaveLength(1);
    expect(resultConflict).toMatchObject({
      ok: false,
      error: { kind: "conflict", retryable: false, message: "Idempotency key reuse conflict" },
    });

    const { api: apiInvalid, calls: callsInvalid } = setup([
      json(400, { error: { code: "invalid_request", message: "Fighters must be distinct" } }),
    ]);
    const resultInvalid = await apiInvalid.createBattle(heroId, heroId);
    expect(callsInvalid).toHaveLength(1);
    expect(resultInvalid).toMatchObject({
      ok: false,
      error: { kind: "invalid", retryable: false, message: "Fighters must be distinct" },
    });
  });
});

describe("battle-api getBattle", () => {
  it("GETs /api/battles/[publicId]", async () => {
    const mockBattle = { battleId: "0000000000cc", combatStatus: "COMPLETED" };
    const { api, calls } = setup([json(200, mockBattle)]);
    const result = await api.getBattle("0000000000cc");
    expect(result).toEqual({ ok: true, data: mockBattle });
    expect(calls[0]!.url).toBe("/api/battles/0000000000cc");
    expect(calls[0]!.init.method).toBe("GET");
  });

  it("maps 404 to not_found without retry", async () => {
    const { api, calls } = setup([json(404, { error: { code: "not_found", message: "Battle not found." } })]);
    const result = await api.getBattle("000000000000");
    expect(calls).toHaveLength(1);
    expect(result).toMatchObject({ ok: false, error: { kind: "not_found", retryable: false } });
  });
});
