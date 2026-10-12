import { randomUUID } from "node:crypto";
import { NextRequest, type NextResponse } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApi, type ApiDeps, SESSION_COOKIE } from "@/lib/api/handlers";
import { cryptoRandom } from "@/lib/generation/random";
import { rulesV1 } from "@/lib/generation/rules-v1";
import { sortLeaderboard } from "@/lib/leaderboard/order";
import { MemoryRateLimitStore } from "@/lib/rate-limit/memory-store";
import { loadServerConfig } from "@/lib/server/config";
import { cleanupSessions } from "@/lib/sessions/service";
import { hashToken } from "@/lib/sessions/crypto";
import { createTestDatabase } from "./helpers/database";

/**
 * Phase 3 API tests (docs/TEST_STRATEGY.md) against a real, migrated PostgreSQL
 * database with a Danish default collation, in a non-UTC process time zone.
 */

const ORIGIN = "http://localhost:3000";
const DAY = 86_400_000;
const ALL_WHEELS = [
  "alignment",
  ...rulesV1.stats,
  ...rulesV1.traitWheels.map((w) => w.id),
] as const;

let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
let clock: { now: Date };
let store: MemoryRateLimitStore;
let api: ReturnType<typeof createApi>;

function makeApi(overrides: Partial<ApiDeps> = {}, env: Record<string, string> = {}) {
  return createApi({
    db: testDb.prisma,
    config: loadServerConfig({ NODE_ENV: "test", ...env }),
    rateLimitStore: store,
    now: () => clock.now,
    rng: cryptoRandom,
    rules: rulesV1,
    ...overrides,
  });
}

beforeAll(async () => {
  testDb = await createTestDatabase();
});

afterAll(async () => {
  await testDb?.drop();
});

beforeEach(async () => {
  await testDb.prisma.character.deleteMany();
  await testDb.prisma.generationSession.deleteMany();
  clock = { now: new Date("2026-10-11T06:00:00.000Z") };
  store = new MemoryRateLimitStore();
  api = makeApi();
});

// ---------------------------------------------------------------------------

type Init = { body?: unknown; headers?: Record<string, string>; cookie?: string; ip?: string };

function request(method: string, path: string, init: Init = {}) {
  const headers: Record<string, string> = {
    origin: ORIGIN,
    "x-real-ip": init.ip ?? "198.51.100.10",
    ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
    ...(init.cookie ? { cookie: `${SESSION_COOKIE}=${init.cookie}` } : {}),
    ...init.headers,
  };
  return new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers,
    body:
      init.body === undefined
        ? undefined
        : typeof init.body === "string"
          ? init.body
          : JSON.stringify(init.body),
  });
}

async function json(response: NextResponse | Response) {
  return { status: response.status, body: await response.json(), headers: response.headers };
}

function cookieOf(response: NextResponse): string | undefined {
  return response.cookies.get(SESSION_COOKIE)?.value;
}

async function start(init: Init & { key?: string } = {}) {
  const response = await api.startSession(
    request("POST", "/api/sessions", {
      body: { playerName: "Test Player" },
      ...init,
      headers: { "idempotency-key": init.key ?? randomUUID(), ...init.headers },
    })
  );
  return { response, cookie: cookieOf(response), ...(await json(response)) };
}

async function reveal(cookie: string | undefined, wheel: unknown, init: Init = {}) {
  return json(
    await api.reveal(
      request("POST", "/api/sessions/current/reveals", { cookie, body: { wheel }, ...init })
    )
  );
}

async function complete(cookie: string | undefined, init: Init = {}) {
  return json(
    await api.complete(request("POST", "/api/sessions/current/complete", { cookie, ...init }))
  );
}

async function current(cookie: string | undefined) {
  return json(await api.getCurrentSession(request("GET", "/api/sessions/current", { cookie })));
}

async function completedCharacter(init: Init = {}) {
  const started = await start(init);
  const done = await complete(started.cookie, init);
  return { cookie: started.cookie!, character: done.body.session.character };
}

// ---------------------------------------------------------------------------

describe("POST /api/sessions", () => {
  it("creates a session with a secure-by-default cookie and stores only its hash", async () => {
    const { status, body, response, cookie } = await start();
    expect(status).toBe(201);
    expect(body.outcome).toBe("created");
    expect(cookie).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const attributes = response.cookies.get(SESSION_COOKIE)!;
    expect(attributes.httpOnly).toBe(true);
    expect(attributes.sameSite).toBe("lax");
    expect(attributes.path).toBe("/");
    expect(new Date(attributes.expires as Date).getTime()).toBe(clock.now.getTime() + 7 * DAY);
    expect(response.headers.get("cache-control")).toBe("no-store");

    const sessions = await testDb.prisma.generationSession.findMany();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]!.tokenHash).toBe(hashToken(cookie!));
    expect(JSON.stringify(sessions)).not.toContain(cookie!);
  });

  it("stores the normalised display name with the new character (ADR-036)", async () => {
    const { status } = await start({ body: { playerName: "  Ravi \t  K  " } });
    expect(status).toBe(201);
    const [character] = await testDb.prisma.character.findMany();
    expect(character!.playerName).toBe("Ravi K");
  });

  it("sets Secure on the cookie in production", async () => {
    const prodApi = makeApi({}, { NODE_ENV: "production", APP_HMAC_SECRET: "p".repeat(32) });
    const response = await prodApi.startSession(
      request("POST", "/api/sessions", {
        body: { playerName: "Test Player" },
        headers: { "idempotency-key": randomUUID() },
      })
    );
    expect(response.cookies.get(SESSION_COOKIE)!.secure).toBe(true);
  });

  it("never returns unrevealed results", async () => {
    const { body } = await start();
    const db = await testDb.prisma.character.findFirstOrThrow();
    const raw = JSON.stringify(body);
    expect(body.session.wheels).toHaveLength(11);
    expect(
      body.session.wheels.every(
        (w: { revealed: boolean; result?: unknown }) => !w.revealed && w.result === undefined
      )
    ).toBe(true);
    expect(body.session.character).toBeUndefined();
    for (const secret of [
      db.name,
      db.powerId,
      db.abilityId,
      db.weaponId,
      db.companionId,
      db.id,
      db.rarity,
    ]) {
      expect(raw).not.toContain(secret);
    }
    // No result fields at all (wheel ids like "strength" legitimately appear as values).
    expect(raw).not.toMatch(
      /"(score|statTotal|traitBonus|value|band|optionId|tier|rarity|name|alignment|result|character)"\s*:/
    );
  });

  it("uses one timestamp for the session and character, at millisecond precision, in UTC", async () => {
    clock.now = new Date("2026-10-11T23:59:59.123Z"); // a different calendar day in Asia/Kolkata
    const { body } = await start();
    const session = await testDb.prisma.generationSession.findFirstOrThrow({
      include: { character: true },
    });
    expect(session.createdAt.toISOString()).toBe("2026-10-11T23:59:59.123Z");
    expect(session.character!.createdAt.toISOString()).toBe("2026-10-11T23:59:59.123Z");
    expect(session.expiresAt.toISOString()).toBe("2026-10-18T23:59:59.123Z");
    expect(body.session.expiresAt).toBe("2026-10-18T23:59:59.123Z");
  });

  it("resumes the visitor's open session instead of creating another", async () => {
    const first = await start();
    const again = await start({ cookie: first.cookie });
    expect(again.status).toBe(200);
    expect(again.body.outcome).toBe("resumed");
    expect(await testDb.prisma.generationSession.count()).toBe(1);
  });

  it("replays a repeated idempotency key without creating a second session", async () => {
    const key = randomUUID();
    const first = await start({ key });
    const replay = await start({ key });
    expect(replay.status).toBe(200);
    expect(replay.body.outcome).toBe("replayed");
    expect(replay.cookie).toBe(first.cookie);
    expect(await testDb.prisma.generationSession.count()).toBe(1);
  });

  it("20 concurrent starts with the same key create exactly one session and character", async () => {
    const key = randomUUID();
    const results = await Promise.all(Array.from({ length: 20 }, () => start({ key })));
    expect(results.every((r) => r.status === 200 || r.status === 201)).toBe(true);
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(new Set(results.map((r) => r.cookie)).size).toBe(1);
    expect(await testDb.prisma.generationSession.count()).toBe(1);
    expect(await testDb.prisma.character.count()).toBe(1);
  });

  it.each([
    ["a missing key", {}],
    ["a key that isn't a UUID", { "idempotency-key": "abc" }],
  ])("rejects %s with 400", async (_name, headers) => {
    const response = await api.startSession(request("POST", "/api/sessions", { headers }));
    expect(response.status).toBe(400);
    expect(await testDb.prisma.generationSession.count()).toBe(0);
  });

  it.each([
    [undefined],
    [{}],
    [{ playerName: "" }],
    [{ playerName: "x" }],
    [{ playerName: "Admin" }],
    [{ playerName: "f u c k" }],
    [{ playerName: "<script>" }],
    [{ playerName: "Ok Name", score: 680 }],
    [{ score: 680 }],
    [{ strength: 100, rarity: "legendary" }],
    ["not json"],
  ])("rejects client-supplied fields %j with 400 and creates nothing", async (body) => {
    const response = await api.startSession(
      request("POST", "/api/sessions", { body, headers: { "idempotency-key": randomUUID() } })
    );
    expect(response.status).toBe(400);
    expect(await testDb.prisma.generationSession.count()).toBe(0);
  });

  it("rejects cross-site requests with 403", async () => {
    const response = await api.startSession(
      request("POST", "/api/sessions", {
        body: { playerName: "Test Player" },
        headers: { "idempotency-key": randomUUID(), origin: "https://evil.example" },
      })
    );
    expect(response.status).toBe(403);
  });
});

describe("rate limits (configured small for tests, ADR-018)", () => {
  beforeEach(() => {
    api = makeApi(
      {},
      {
        RATE_LIMIT_NEW_SESSIONS_PER_MINUTE: "2",
        RATE_LIMIT_NEW_SESSIONS_PER_HOUR: "3",
        RATE_LIMIT_REVEALS_PER_MINUTE: "2",
      }
    );
  });

  it("returns 429 with Retry-After once an IP has started too many sessions", async () => {
    await start();
    await start();
    const third = await start();
    expect(third.status).toBe(429);
    expect(third.headers.get("retry-after")).toBe("60");
    expect(third.body.error.code).toBe("rate_limited");
    expect(await testDb.prisma.generationSession.count()).toBe(2);
  });

  it("10 simultaneous new sessions from one IP create exactly the limit", async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () => start()));
    expect(results.filter((r) => r.status === 201)).toHaveLength(2);
    expect(results.filter((r) => r.status === 429)).toHaveLength(8);
    expect(
      results.filter((r) => r.status === 429).every((r) => r.headers.get("retry-after") === "60")
    ).toBe(true);
    expect(await testDb.prisma.generationSession.count()).toBe(2);
  });

  it("simultaneous reveals in one session cannot exceed the per-session limit", async () => {
    const { cookie } = await start();
    const results = await Promise.all(Array.from({ length: 10 }, () => reveal(cookie, "strength")));
    expect(results.filter((r) => r.status === 200)).toHaveLength(2);
    expect(results.filter((r) => r.status === 429)).toHaveLength(8);
  });

  it("resets after the window and enforces the hourly limit", async () => {
    await start();
    await start();
    clock.now = new Date(clock.now.getTime() + 60_000);
    expect((await start()).status).toBe(201);
    clock.now = new Date(clock.now.getTime() + 60_000);
    const fourth = await start();
    expect(fourth.status).toBe(429);
    expect(Number(fourth.headers.get("retry-after"))).toBeGreaterThan(60);
  });

  it("does not count resumes or idempotent replays", async () => {
    const key = randomUUID();
    const first = await start({ key });
    for (let i = 0; i < 5; i++) {
      expect((await start({ key })).status).toBe(200);
      expect((await start({ cookie: first.cookie })).status).toBe(200);
    }
    expect((await start()).status).toBe(201);
  });

  it("limits per IP, so another address is unaffected", async () => {
    await start();
    await start();
    expect((await start()).status).toBe(429);
    expect((await start({ ip: "198.51.100.99" })).status).toBe(201);
  });

  it("limits reveals per session, independently between sessions", async () => {
    const a = await start({ ip: "203.0.113.1" });
    const b = await start({ ip: "203.0.113.2" });
    expect((await reveal(a.cookie, "strength")).status).toBe(200);
    expect((await reveal(a.cookie, "strength")).status).toBe(200);
    const limited = await reveal(a.cookie, "speed");
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("60");
    expect((await reveal(b.cookie, "strength")).status).toBe(200);
  });

  it("never stores a raw IP in the rate-limit store", async () => {
    await start({ ip: "203.0.113.77" });
    const keys = [...(store as unknown as { windows: Map<string, unknown> }).windows.keys()];
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.join()).not.toContain("203.0.113.77");
  });
});

describe("revealing wheels", () => {
  it("returns only the requested wheel, and the same value when repeated", async () => {
    const { cookie } = await start();
    const db = await testDb.prisma.character.findFirstOrThrow();
    const first = await reveal(cookie, "strength");
    expect(first.status).toBe(200);
    expect(first.body.result).toEqual({
      wheel: "strength",
      kind: "stat",
      value: db.strength,
      band: rulesV1.statBands.find((b) => db.strength >= b.min && db.strength <= b.max)!.id,
    });
    const again = await reveal(cookie, "strength");
    expect(again.body.result).toEqual(first.body.result);
    const revealed = first.body.session.wheels.filter((w: { revealed: boolean }) => w.revealed);
    expect(revealed.map((w: { id: string }) => w.id)).toEqual(["strength"]);
    expect(JSON.stringify(first.body)).not.toContain(db.powerId);
  });

  it("reveals trait wheels with their option and tier", async () => {
    const { cookie } = await start();
    const db = await testDb.prisma.character.findFirstOrThrow();
    const { body } = await reveal(cookie, "power");
    const option = rulesV1.traitWheels[0]!.options.find((o) => o.id === db.powerId)!;
    expect(body.result).toEqual({
      wheel: "power",
      kind: "trait",
      optionId: option.id,
      label: option.label,
      tier: option.tier,
    });
  });

  it.each([
    ["an unknown wheel", { wheel: "charisma" }],
    ["rarity (derived, not a wheel)", { wheel: "rarity" }],
    ["extra fields", { wheel: "strength", strength: 100 }],
    ["a missing wheel", {}],
  ])("rejects %s with 400 without changing the session", async (_name, body) => {
    const { cookie } = await start();
    const before = await testDb.prisma.generationSession.findFirstOrThrow();
    const response = await api.reveal(
      request("POST", "/api/sessions/current/reveals", { cookie, body })
    );
    expect(response.status).toBe(400);
    const after = await testDb.prisma.generationSession.findFirstOrThrow();
    expect(after.revealed).toEqual(before.revealed);
  });

  it("returns 404 without a session cookie or with an unknown one", async () => {
    expect((await reveal(undefined, "strength")).status).toBe(404);
    expect((await reveal("x".repeat(43), "strength")).status).toBe(404);
  });

  it("completes the character automatically when the last wheel is revealed", async () => {
    const { cookie } = await start();
    let last;
    for (const wheel of ALL_WHEELS) last = await reveal(cookie, wheel);
    expect(last!.body.session.status).toBe("completed");
    expect(last!.body.session.character.score).toBeGreaterThanOrEqual(6);
    const session = await testDb.prisma.generationSession.findFirstOrThrow({
      include: { character: true },
    });
    expect(session.status).toBe("COMPLETED");
    expect(session.revealed).toEqual([...ALL_WHEELS]);
    expect(session.completedAt!.getTime()).toBe(clock.now.getTime());
    expect(session.character!.completedAt!.getTime()).toBe(clock.now.getTime());
  });
});

describe("completing a session", () => {
  it("reveals everything remaining and returns the full character", async () => {
    const { cookie } = await start();
    await reveal(cookie, "luck");
    const { status, body } = await complete(cookie);
    expect(status).toBe(200);
    const db = await testDb.prisma.character.findFirstOrThrow();
    expect(body.session.status).toBe("completed");
    expect(body.session.wheels.every((w: { revealed: boolean }) => w.revealed)).toBe(true);
    expect(body.session.character).toMatchObject({
      id: db.id,
      name: db.name,
      alignment: db.alignment.toLowerCase(),
      score: db.score,
      rarity: db.rarity.toLowerCase(),
      statTotal: db.statTotal,
      traitBonus: db.traitBonus,
    });
    const session = await testDb.prisma.generationSession.findFirstOrThrow();
    expect(session.revealed[0]).toBe("luck"); // reveal order preserved
  });

  it("20 concurrent completes set completedAt exactly once", async () => {
    const { cookie } = await start();
    // A clock that advances on every read, so a double completion would write
    // different completedAt values and be detected.
    let tick = 0;
    const base = clock.now.getTime();
    api = makeApi({ now: () => new Date(base + 1000 + tick++) });
    const results = await Promise.all(Array.from({ length: 20 }, () => complete(cookie)));
    expect(results.every((r) => r.status === 200)).toBe(true);
    const completedAts = new Set(results.map((r) => r.body.session.character.completedAt));
    expect(completedAts.size).toBe(1);
    const db = await testDb.prisma.character.findFirstOrThrow();
    expect(db.completedAt!.toISOString()).toBe([...completedAts][0]);
  });

  it("rejects a body with client-supplied fields", async () => {
    const { cookie } = await start();
    const response = await api.complete(
      request("POST", "/api/sessions/current/complete", { cookie, body: { score: 680 } })
    );
    expect(response.status).toBe(400);
    expect((await testDb.prisma.character.findFirstOrThrow()).completedAt).toBeNull();
  });

  it("starting again after completion creates a new character", async () => {
    const { cookie } = await completedCharacter();
    const next = await start({ cookie });
    expect(next.status).toBe(201);
    expect(await testDb.prisma.character.count()).toBe(2);
  });
});

describe("expiry (7 days) and resumption", () => {
  it("is resumable until just before expiresAt and expired from then on", async () => {
    const { cookie } = await start();
    await reveal(cookie, "speed");
    clock.now = new Date(clock.now.getTime() + 7 * DAY - 1);
    const resumed = await current(cookie);
    expect(resumed.status).toBe(200);
    expect(resumed.body.session.wheels.find((w: { id: string }) => w.id === "speed").revealed).toBe(
      true
    );

    clock.now = new Date(clock.now.getTime() + 1);
    expect((await current(cookie)).status).toBe(410);
    expect((await reveal(cookie, "luck")).status).toBe(410);
    expect((await complete(cookie)).status).toBe(410);
    const session = await testDb.prisma.generationSession.findFirstOrThrow({
      include: { character: true },
    });
    expect(session.status).toBe("EXPIRED");
    expect(session.character!.completedAt).toBeNull();
  });

  it("starting with an expired session's cookie creates a new session", async () => {
    const { cookie } = await start();
    clock.now = new Date(clock.now.getTime() + 8 * DAY);
    const next = await start({ cookie });
    expect(next.status).toBe(201);
    expect(next.cookie).not.toBe(cookie);
  });

  it("GET /api/sessions/current returns 404 without a session", async () => {
    expect((await current(undefined)).status).toBe(404);
  });
});

describe("retention cleanup (30 days after expiry)", () => {
  it("deletes only expired, unfinished sessions older than 30 days past expiry", async () => {
    const created = clock.now.getTime();
    const abandoned = await start();
    const open = await start();
    await completedCharacter();
    void abandoned;
    void open;

    const expiry = created + 7 * DAY;
    const justBefore = await cleanupSessions(testDb.prisma, new Date(expiry + 30 * DAY - 1));
    expect(justBefore).toEqual({ expired: 2, deleted: 0 });
    expect(await testDb.prisma.generationSession.count()).toBe(3);

    const after = await cleanupSessions(testDb.prisma, new Date(expiry + 30 * DAY));
    expect(after.deleted).toBe(2);
    const remaining = await testDb.prisma.generationSession.findMany({
      include: { character: true },
    });
    expect(remaining).toHaveLength(1);
    expect(remaining[0]!.status).toBe("COMPLETED");
    expect(await testDb.prisma.character.count()).toBe(1);
  });

  it("never deletes open sessions that have not expired", async () => {
    await start();
    expect(await cleanupSessions(testDb.prisma, new Date(clock.now.getTime() + DAY))).toEqual({
      expired: 0,
      deleted: 0,
    });
  });
});

describe("public characters", () => {
  it("returns 404 for unfinished, hidden, malformed and unknown ids", async () => {
    await start();
    const unfinished = await testDb.prisma.character.findFirstOrThrow();
    const { character } = await completedCharacter({ ip: "198.51.100.20" });
    await testDb.prisma.character.update({
      where: { id: character.id },
      data: { hiddenAt: clock.now },
    });
    for (const id of [unfinished.id, character.id, "NOT-AN-ID", "zzzzzzzzzzzz"]) {
      expect((await api.character(request("GET", `/api/characters/${id}`), id)).status).toBe(404);
    }
  });

  it("returns a completed character without private fields", async () => {
    const { character } = await completedCharacter();
    const { status, body } = await json(
      await api.character(request("GET", `/api/characters/${character.id}`), character.id)
    );
    expect(status).toBe(200);
    expect(body.character).toEqual(character);
    expect(JSON.stringify(body)).not.toMatch(/sessionId|tokenHash|idempotency|rulesHash|hiddenAt/);
  });
});

describe("leaderboards", () => {
  async function seedCompleted(count: number) {
    for (let i = 0; i < count; i++) {
      clock.now = new Date(clock.now.getTime() + 1000 * (i % 3)); // repeated createdAt values
      await completedCharacter({ ip: `198.51.100.${(i % 200) + 1}` });
    }
  }

  async function allPages(board: string, limit: number) {
    const ids: string[] = [];
    const ranks: number[] = [];
    let cursor: string | null = null;
    for (;;) {
      const qs = new URLSearchParams({
        board,
        limit: String(limit),
        ...(cursor ? { cursor } : {}),
      });
      const { status, body } = await json(
        await api.leaderboard(request("GET", `/api/leaderboards?${qs}`))
      );
      expect(status).toBe(200);
      ids.push(...body.entries.map((e: { id: string }) => e.id));
      ranks.push(...body.entries.map((e: { rank: number }) => e.rank));
      if (!body.nextCursor) break;
      cursor = body.nextCursor;
    }
    return { ids, ranks };
  }

  it("paginates in the approved order with stable, non-overlapping pages and correct ranks", async () => {
    await seedCompleted(30);
    await start(); // unfinished: must not appear
    const rows = await testDb.prisma.character.findMany({ where: { completedAt: { not: null } } });
    const expected = sortLeaderboard(rows).map((r) => r.id);

    const { ids, ranks } = await allPages("all", 7);
    expect(ids).toEqual(expected);
    expect(ranks).toEqual(expected.map((_, i) => i + 1));
  });

  it("filters heroes and villains", async () => {
    await seedCompleted(20);
    const rows = await testDb.prisma.character.findMany({ where: { completedAt: { not: null } } });
    for (const [board, alignment] of [
      ["heroes", "HERO"],
      ["villains", "VILLAIN"],
    ] as const) {
      const expected = sortLeaderboard(rows.filter((r) => r.alignment === alignment)).map(
        (r) => r.id
      );
      expect((await allPages(board, 4)).ids).toEqual(expected);
    }
  });

  it("returns public fields only", async () => {
    await seedCompleted(1);
    const { body } = await json(await api.leaderboard(request("GET", "/api/leaderboards")));
    expect(Object.keys(body.entries[0]).sort()).toEqual(
      ["alignment", "createdAt", "id", "name", "playerName", "rank", "rarity", "score"].sort()
    );
  });

  it.each([
    ["board", "board=everyone"],
    ["cursor", "cursor=%%%"],
    ["limit", "limit=500"],
    ["extra parameter", "score=680"],
  ])("rejects an invalid %s with 400", async (_name, qs) => {
    const response = await api.leaderboard(request("GET", `/api/leaderboards?${qs}`));
    expect(response.status).toBe(400);
  });

  it("uses the partial leaderboard indexes for page queries", async () => {
    await seedCompleted(5);
    const { body } = await json(await api.leaderboard(request("GET", "/api/leaderboards?limit=2")));
    testDb.queries.length = 0;
    await api.leaderboard(request("GET", `/api/leaderboards?limit=2&cursor=${body.nextCursor}`));
    await api.leaderboard(request("GET", "/api/leaderboards?board=villains&limit=2"));
    const pageQueries = testDb.queries.filter(
      (q) => /ORDER BY/i.test(q.query) && /"Character"/.test(q.query)
    );
    expect(pageQueries.length).toBeGreaterThanOrEqual(2);

    const { Client } = await import("pg");
    const client = new Client({ connectionString: testDb.url });
    await client.connect();
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL enable_seqscan = off");
      for (const q of pageQueries) {
        const plan = await client.query(`EXPLAIN ${q.query}`, JSON.parse(q.params));
        expect(plan.rows.map((r) => r["QUERY PLAN"]).join("\n")).toMatch(
          /character_board_(all|side)/
        );
      }
    } finally {
      await client.query("ROLLBACK");
      await client.end();
    }
  });
});
