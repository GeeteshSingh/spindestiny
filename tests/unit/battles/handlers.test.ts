// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createBattleHandlers } from "@/lib/battles/handlers";
import type { BattleServiceDeps } from "@/lib/battles/service";

const mockInitiate = vi.fn();
const mockGetBattle = vi.fn();
const mockListEligible = vi.fn();

vi.mock("@/lib/battles/service", () => ({
  initiateBattle: (...args: unknown[]) => mockInitiate(...args),
  getBattle: (...args: unknown[]) => mockGetBattle(...args),
  listEligibleFighters: (...args: unknown[]) => mockListEligible(...args),
}));

const dummyDeps = {} as unknown as BattleServiceDeps;

function makeRequest(
  url: string,
  method = "GET",
  body?: unknown,
  headers: Record<string, string> = {}
): NextRequest {
  return new NextRequest(new URL(url, "http://localhost:3000"), {
    method,
    headers: {
      "Content-Type": "application/json",
      "sec-fetch-site": "same-origin",
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe("Battle Route Handlers", () => {
  it("POST /api/battles successfully creates a battle", async () => {
    mockInitiate.mockResolvedValueOnce({
      battleId: "000000000001",
      combatStatus: "COMPLETED",
      rulesVersion: "battle-v1",
      winner: { characterId: "00000000000a", side: "HERO", victoryReason: "KO" },
      roundCount: 10,
      eventCount: 21,
      narrationStatus: "PENDING",
      shareUrl: "/battles/000000000001",
      createdAt: new Date().toISOString(),
    });

    const handlers = createBattleHandlers(dummyDeps);
    const req = makeRequest("http://localhost:3000/api/battles", "POST", {
      heroCharacterId: "00000000000a",
      villainCharacterId: "00000000000b",
      idempotencyKey: "a0000000-0000-4000-8000-000000000001",
    });

    const res = await handlers.createBattle(req);
    const data = await res.json();
    expect(res.status).toBe(201);
    expect(data.battleId).toBe("000000000001");
    expect(data.winner.side).toBe("HERO");
  });

  it("POST /api/battles returns 200 when idempotency key replays an existing battle", async () => {
    mockInitiate.mockResolvedValueOnce({
      battleId: "000000000001",
      combatStatus: "COMPLETED",
      rulesVersion: "battle-v1",
      winner: { characterId: "00000000000a", side: "HERO", victoryReason: "KO" },
      roundCount: 10,
      eventCount: 21,
      narrationStatus: "PENDING",
      shareUrl: "/battles/000000000001",
      createdAt: new Date().toISOString(),
      isReplay: true,
    });

    const handlers = createBattleHandlers(dummyDeps);
    const req = makeRequest(
      "http://localhost:3000/api/battles",
      "POST",
      {
        heroCharacterId: "00000000000a",
        villainCharacterId: "00000000000b",
      },
      { "idempotency-key": "a0000000-0000-4000-8000-000000000001" }
    );

    const res = await handlers.createBattle(req);
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.battleId).toBe("000000000001");
    expect(data.isReplay).toBe(true);
  });

  it("POST /api/battles returns 409 Conflict when idempotency key is reused for different fighters", async () => {
    const { IdempotencyConflictError } = await import("@/lib/battles/repository");
    mockInitiate.mockRejectedValueOnce(
      new IdempotencyConflictError("Idempotency key already used for a different fighter pairing.")
    );

    const handlers = createBattleHandlers(dummyDeps);
    const req = makeRequest("http://localhost:3000/api/battles", "POST", {
      heroCharacterId: "00000000000a",
      villainCharacterId: "00000000000c",
      idempotencyKey: "a0000000-0000-4000-8000-000000000001",
    });

    const res = await handlers.createBattle(req);
    expect(res.status).toBe(409);
    const data = await res.json();
    expect(data.error.code).toBe("conflict");
    expect(data.error.message).toContain("different fighter pairing");
  });

  it("POST /api/battles returns 400 when Idempotency-Key header is not a valid UUID", async () => {
    const handlers = createBattleHandlers(dummyDeps);
    const req = makeRequest(
      "http://localhost:3000/api/battles",
      "POST",
      { heroCharacterId: "00000000000a", villainCharacterId: "00000000000b" },
      { "idempotency-key": "not-a-valid-uuid" }
    );

    const res = await handlers.createBattle(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error.code).toBe("invalid_request");
    expect(data.error.message).toContain("Idempotency-Key header must be a valid UUID");
  });

  it("POST /api/battles returns 400 when Idempotency-Key header and body do not match", async () => {
    const handlers = createBattleHandlers(dummyDeps);
    const req = makeRequest(
      "http://localhost:3000/api/battles",
      "POST",
      {
        heroCharacterId: "00000000000a",
        villainCharacterId: "00000000000b",
        idempotencyKey: "a0000000-0000-4000-8000-000000000001",
      },
      { "idempotency-key": "b0000000-0000-4000-8000-000000000002" }
    );

    const res = await handlers.createBattle(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error.code).toBe("invalid_request");
    expect(data.error.message).toContain("do not match");
  });

  it("POST /api/battles returns 500 when an ordinary database failure occurs", async () => {
    mockInitiate.mockRejectedValueOnce(new Error("Connection refused"));

    const handlers = createBattleHandlers(dummyDeps);
    const req = makeRequest("http://localhost:3000/api/battles", "POST", {
      heroCharacterId: "00000000000a",
      villainCharacterId: "00000000000b",
    });

    const res = await handlers.createBattle(req);
    expect(res.status).toBe(500);
    const data = await res.json();
    expect(data.error.code).toBe("internal");
  });

  it("POST /api/battles rejects cross-site requests with 403", async () => {
    const handlers = createBattleHandlers(dummyDeps);
    const req = makeRequest(
      "http://localhost:3000/api/battles",
      "POST",
      { heroCharacterId: "00000000000a", villainCharacterId: "00000000000b" },
      { "sec-fetch-site": "cross-site" }
    );

    const res = await handlers.createBattle(req);
    expect(res.status).toBe(403);
    const data = await res.json();
    expect(data.error.code).toBe("forbidden");
  });

  it("POST /api/battles rejects invalid JSON with 400", async () => {
    const handlers = createBattleHandlers(dummyDeps);
    const req = new NextRequest("http://localhost:3000/api/battles", {
      method: "POST",
      headers: { "sec-fetch-site": "same-origin" },
      body: "{invalid-json",
    });

    const res = await handlers.createBattle(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error.code).toBe("invalid_request");
  });

  it("POST /api/battles rejects missing or invalid fields with 400", async () => {
    const handlers = createBattleHandlers(dummyDeps);
    const req = makeRequest("http://localhost:3000/api/battles", "POST", {
      heroCharacterId: "not-12-chars",
    });

    const res = await handlers.createBattle(req);
    expect(res.status).toBe(400);
  });

  it("GET /api/battles/eligible-characters validates query alignment", async () => {
    const handlers = createBattleHandlers(dummyDeps);
    const req = makeRequest(
      "http://localhost:3000/api/battles/eligible-characters?alignment=UNKNOWN"
    );

    const res = await handlers.listEligible(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error.code).toBe("invalid_request");
  });

  it("GET /api/battles/[publicId] rejects invalid id formats with 404", async () => {
    const handlers = createBattleHandlers(dummyDeps);
    const req = makeRequest("http://localhost:3000/api/battles/invalid-id!");

    const res = await handlers.getBattleByPublicId(req, "invalid-id!");
    expect(res.status).toBe(404);
    const data = await res.json();
    expect(data.error.code).toBe("not_found");
  });
});
