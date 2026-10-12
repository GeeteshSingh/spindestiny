import { randomUUID } from "node:crypto";
import { NextRequest, type NextResponse } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApi, type ApiDeps, SESSION_COOKIE } from "@/lib/api/handlers";
import { cryptoRandom, type RandomSource } from "@/lib/generation/random";
import { rulesHash } from "@/lib/generation/rules-hash";
import { rulesV1 } from "@/lib/generation/rules-v1";
import { rulesV2 } from "@/lib/generation/rules-v2";
import { MemoryRateLimitStore } from "@/lib/rate-limit/memory-store";
import { loadServerConfig } from "@/lib/server/config";
import { hashToken } from "@/lib/sessions/crypto";
import { createTestDatabase } from "./helpers/database";

/**
 * Phase 4 Amendment A (ADR-026): rules v2, reveal order, Antihero choice, compatibility
 * with v1 sessions and characters. Real PostgreSQL (Danish ICU default), non-UTC TZ.
 */

const ORIGIN = "http://localhost:3000";
const REVEAL_ORDER = [
  "strength",
  "speed",
  "intelligence",
  "durability",
  "stamina",
  "luck",
  "power",
  "ability",
  "weapon",
  "companion",
  "alignment",
] as const;

let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
let store: MemoryRateLimitStore;
let api: ReturnType<typeof createApi>;
let clock: { now: Date };

/** Forces the next character's alignment draw (the first draw of each generation). */
const forced: { draw: number | null } = { draw: null };
const rng: RandomSource = {
  int(min, maxExclusive) {
    if (forced.draw !== null && maxExclusive === 10_000) {
      const draw = forced.draw;
      forced.draw = null;
      return draw;
    }
    return cryptoRandom.int(min, maxExclusive);
  },
};
const HERO = 0;
const VILLAIN = 5000;
const ANTIHERO = 9000;

function makeApi(overrides: Partial<ApiDeps> = {}) {
  return createApi({
    db: testDb.prisma,
    config: loadServerConfig({ NODE_ENV: "test" }),
    rateLimitStore: store,
    now: () => clock.now,
    rng,
    rules: rulesV2,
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
  clock = { now: new Date("2026-10-12T06:00:00.000Z") };
  store = new MemoryRateLimitStore();
  api = makeApi();
  forced.draw = null;
});

type Init = { body?: unknown; cookie?: string; headers?: Record<string, string> };
function request(method: string, path: string, init: Init = {}) {
  return new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers: {
      origin: ORIGIN,
      "x-real-ip": "198.51.100.20",
      ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
      ...(init.cookie ? { cookie: `${SESSION_COOKIE}=${init.cookie}` } : {}),
      ...init.headers,
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}
async function json(response: NextResponse | Response) {
  return { status: response.status, body: await response.json() };
}
async function start(alignmentDraw?: number, which = api) {
  if (alignmentDraw !== undefined) forced.draw = alignmentDraw;
  const response = await which.startSession(
    request("POST", "/api/sessions", {
      body: { playerName: "Test Player" },
      headers: { "idempotency-key": randomUUID() },
    })
  );
  return {
    cookie: response.cookies.get(SESSION_COOKIE)?.value,
    ...(await json(response)),
  };
}
const reveal = async (cookie: string | undefined, wheel: string, which = api) =>
  json(
    await which.reveal(
      request("POST", "/api/sessions/current/reveals", { cookie, body: { wheel } })
    )
  );
const complete = async (cookie: string | undefined) =>
  json(await api.complete(request("POST", "/api/sessions/current/complete", { cookie })));
const choose = async (cookie: string | undefined, path: unknown, init: Init = {}) =>
  json(
    await api.antiheroPath(
      request("POST", "/api/sessions/current/antihero-path", { cookie, body: { path }, ...init })
    )
  );
const current = async (cookie: string | undefined) =>
  json(await api.getCurrentSession(request("GET", "/api/sessions/current", { cookie })));
const row = async (cookie: string) =>
  testDb.prisma.generationSession.findUniqueOrThrow({
    where: { tokenHash: hashToken(cookie) },
    include: { character: true },
  });
async function revealAll(cookie: string) {
  for (const wheel of REVEAL_ORDER) expect((await reveal(cookie, wheel)).status).toBe(200);
}

// ---------------------------------------------------------------------------

describe("rules v2 for new sessions", () => {
  it("stamps new characters with rules v2 and its hash, in season 1", async () => {
    const { cookie, body } = await start();
    expect(body.session.rulesVersion).toBe(2);
    const { character } = await row(cookie!);
    expect(character!.rulesVersion).toBe(2);
    expect(character!.rulesHash).toBe(rulesHash(rulesV2));
    expect(character!.season).toBe(1);
  });

  it("can generate all three alignments", async () => {
    for (const [draw, alignment] of [
      [HERO, "HERO"],
      [VILLAIN, "VILLAIN"],
      [ANTIHERO, "ANTIHERO"],
    ] as const) {
      const { cookie } = await start(draw);
      expect((await row(cookie!)).character!.alignment).toBe(alignment);
    }
  });
});

describe("reveal order (v2)", () => {
  it("rejects alignment before the other ten and any skipped wheel, changing nothing", async () => {
    const { cookie } = await start();
    for (const wheel of ["alignment", "speed", "power", "companion"]) {
      const res = await reveal(cookie, wheel);
      expect(res.status, wheel).toBe(409);
      expect(res.body.error.code).toBe("out_of_order");
    }
    expect((await row(cookie!)).revealed).toEqual([]);
  });

  it("reveals in order, alignment last; repeats return the stored value", async () => {
    const { cookie } = await start(HERO);
    const first = await reveal(cookie, "strength");
    const again = await reveal(cookie, "strength");
    expect(again.body.result).toEqual(first.body.result);
    for (const wheel of REVEAL_ORDER.slice(1, -1)) await reveal(cookie, wheel);
    expect((await row(cookie!)).revealed).toEqual(REVEAL_ORDER.slice(0, -1));
    const last = await reveal(cookie, "alignment");
    expect(last.body.result).toEqual({ wheel: "alignment", kind: "alignment", alignment: "hero" });
    expect(last.body.session.status).toBe("completed");
    expect(last.body.session.pendingChoice).toBeNull();
    expect(last.body.session.character.antiheroPath).toBeNull();
  });

  it("skip to the end reveals the rest in order", async () => {
    const { cookie } = await start(VILLAIN);
    await reveal(cookie, "strength");
    const done = await complete(cookie);
    expect(done.body.session.status).toBe("completed");
    expect((await row(cookie!)).revealed).toEqual([...REVEAL_ORDER]);
  });
});

describe("Antihero choice", () => {
  it("waits for the choice: open, not public, not ranked, pendingChoice set", async () => {
    const { cookie } = await start(ANTIHERO);
    await revealAll(cookie!);
    const now = await current(cookie);
    expect(now.body.session.status).toBe("open");
    expect(now.body.session.pendingChoice).toBe("antihero_path");
    expect(now.body.session.character).toBeUndefined();
    const alignment = now.body.session.wheels.find((w: { id: string }) => w.id === "alignment");
    expect(alignment.result.alignment).toBe("antihero");
    const { character, completedAt } = await row(cookie!);
    expect(completedAt).toBeNull();
    expect(character!.completedAt).toBeNull();
    const pub = await api.character(request("GET", "/x"), character!.id);
    expect(pub.status).toBe(404);
    const board = await json(await api.leaderboard(request("GET", "/api/leaderboards")));
    expect(board.body.entries).toEqual([]);
  });

  it("skip to the end also stops for the choice", async () => {
    const { cookie } = await start(ANTIHERO);
    const done = await complete(cookie);
    expect(done.body.session.status).toBe("open");
    expect(done.body.session.pendingChoice).toBe("antihero_path");
  });

  it("records the choice permanently, completes the character and survives resume", async () => {
    const { cookie } = await start(ANTIHERO);
    await revealAll(cookie!);
    const before = await row(cookie!);
    const saved = await choose(cookie, "save");
    expect(saved.status).toBe(200);
    expect(saved.body.session.status).toBe("completed");
    expect(saved.body.session.character).toMatchObject({
      alignment: "antihero",
      antiheroPath: "save",
    });
    // Same choice again: idempotent. Different choice: rejected.
    expect((await choose(cookie, "save")).status).toBe(200);
    const other = await choose(cookie, "destroy");
    expect(other.status).toBe(409);
    expect(other.body.error.code).toBe("choice_locked");
    const after = await row(cookie!);
    expect(after.character!.antiheroPath).toBe("SAVE");
    expect(after.status).toBe("COMPLETED");
    // Nothing about the character changed except the path and completion.
    const unchanged = (c: Record<string, unknown>) =>
      Object.fromEntries(
        Object.entries(c).filter(([k]) => k !== "antiheroPath" && k !== "completedAt")
      );
    expect(unchanged(after.character!)).toEqual(unchanged(before.character!));
    expect((await current(cookie)).body.session.character.antiheroPath).toBe("save");
  });

  it("20 concurrent choices with both paths record exactly one", async () => {
    const { cookie } = await start(ANTIHERO);
    await revealAll(cookie!);
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => choose(cookie, i % 2 ? "destroy" : "save"))
    );
    const { character } = await row(cookie!);
    const winner = character!.antiheroPath!.toLowerCase();
    for (const [i, res] of results.entries()) {
      const path = i % 2 ? "destroy" : "save";
      expect(res.status).toBe(path === winner ? 200 : 409);
    }
    expect(character!.completedAt).not.toBeNull();
  });

  it.each([
    ["before every wheel is revealed", ANTIHERO, 10],
    ["for a hero", HERO, 11],
    ["for a villain", VILLAIN, 11],
  ])("is unavailable %s", async (_label, draw, reveals) => {
    const { cookie } = await start(draw);
    for (const wheel of REVEAL_ORDER.slice(0, reveals)) await reveal(cookie, wheel);
    const res = await choose(cookie, "destroy");
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("choice_unavailable");
    expect((await row(cookie!)).character!.antiheroPath).toBeNull();
  });

  it("validates input, origin and session", async () => {
    const { cookie } = await start(ANTIHERO);
    await revealAll(cookie!);
    for (const path of ["SAVE", "both", "", null, 1])
      expect((await choose(cookie, path)).status).toBe(400);
    const extra = await json(
      await api.antiheroPath(
        request("POST", "/api/sessions/current/antihero-path", {
          cookie,
          body: { path: "save", score: 680 },
        })
      )
    );
    expect(extra.status).toBe(400);
    expect(
      (await choose(cookie, "save", { headers: { origin: "https://evil.example" } })).status
    ).toBe(403);
    expect((await choose(undefined, "save")).status).toBe(404);
    expect((await row(cookie!)).character!.antiheroPath).toBeNull();
  });

  it("an expired Antihero can't choose and is never published", async () => {
    const { cookie } = await start(ANTIHERO);
    await revealAll(cookie!);
    clock.now = new Date(clock.now.getTime() + 7 * 86_400_000);
    expect((await choose(cookie, "save")).status).toBe(410);
    expect((await row(cookie!)).character!.completedAt).toBeNull();
  });
});

describe("compatibility with rules v1", () => {
  it("an unfinished v1 session keeps v1: any order, Hero or Villain, v1 hash", async () => {
    const v1Api = makeApi({ rules: rulesV1 });
    const { cookie } = await start(undefined, v1Api);
    // Rules v2 is deployed; the same visitor resumes against the v2 server.
    const resumed = await current(cookie);
    expect(resumed.body.session.rulesVersion).toBe(1);
    // v1 behaviour: alignment can be revealed first.
    const alignment = await reveal(cookie, "alignment");
    expect(alignment.status).toBe(200);
    expect(["hero", "villain"]).toContain(alignment.body.result.alignment);
    const done = await complete(cookie);
    expect(done.body.session.status).toBe("completed");
    expect(done.body.session.pendingChoice).toBeNull();
    const { character } = await row(cookie!);
    expect(character!.rulesVersion).toBe(1);
    expect(character!.rulesHash).toBe(rulesHash(rulesV1));
    expect(character!.antiheroPath).toBeNull();
  });
});

describe("leaderboards and public pages", () => {
  it("Antiheroes appear on all-characters only; existing order unchanged", async () => {
    const ids: Record<string, string> = {};
    for (const [label, draw] of [
      ["hero", HERO],
      ["villain", VILLAIN],
      ["antihero", ANTIHERO],
    ] as const) {
      const { cookie } = await start(draw);
      await complete(cookie);
      if (label === "antihero") await choose(cookie, "destroy");
      ids[label] = (await row(cookie!)).character!.id;
    }
    const board = async (name: string) =>
      (await json(await api.leaderboard(request("GET", `/api/leaderboards?board=${name}`)))).body
        .entries as { id: string; alignment: string; score: number }[];
    const all = await board("all");
    expect(all.map((e) => e.id).sort()).toEqual(Object.values(ids).sort());
    expect(all.find((e) => e.id === ids.antihero)!.alignment).toBe("antihero");
    for (let i = 1; i < all.length; i++)
      expect(all[i - 1]!.score).toBeGreaterThanOrEqual(all[i]!.score);
    expect((await board("heroes")).map((e) => e.id)).toEqual([ids.hero]);
    expect((await board("villains")).map((e) => e.id)).toEqual([ids.villain]);

    const pub = await json(await api.character(request("GET", "/x"), ids.antihero!));
    expect(pub.body.character).toMatchObject({ alignment: "antihero", antiheroPath: "destroy" });
    expect(JSON.stringify(pub.body)).not.toMatch(/sessionId|tokenHash|hiddenAt/);
  });
});

describe("database constraints", () => {
  it("rejects a path on a non-Antihero and a completed Antihero without a path", async () => {
    const { cookie: hero } = await start(HERO);
    const heroId = (await row(hero!)).character!.id;
    await expect(
      testDb.prisma.$executeRawUnsafe(
        `UPDATE "Character" SET "antiheroPath" = 'SAVE' WHERE id = $1`,
        heroId
      )
    ).rejects.toThrow(/Character_antihero_path_check/);

    const { cookie: anti } = await start(ANTIHERO);
    const antiId = (await row(anti!)).character!.id;
    await expect(
      testDb.prisma.$executeRawUnsafe(
        `UPDATE "Character" SET "completedAt" = "createdAt" WHERE id = $1`,
        antiId
      )
    ).rejects.toThrow(/Character_antihero_completed_check/);
  });
});
