import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { findPublicCharacter } from "@/lib/characters/public-query";
import { rarityForScore } from "@/lib/generation/scoring";
import { rulesV1 } from "@/lib/generation/rules-v1";
import { sortLeaderboard } from "@/lib/leaderboard/order";
import { leaderboardRank, listLeaderboard, type Board } from "@/lib/leaderboard/query";
import { createTestDatabase } from "./helpers/database";

/**
 * Phase 5 data access for public pages (character page, leaderboards, home featured)
 * against a real, migrated PostgreSQL database with a Danish default collation.
 */

let testDb: Awaited<ReturnType<typeof createTestDatabase>>;

beforeAll(async () => {
  testDb = await createTestDatabase();
});

afterAll(async () => {
  await testDb?.drop();
});

beforeEach(async () => {
  await testDb.prisma.character.deleteMany();
  await testDb.prisma.generationSession.deleteMany();
});

let counter = 1;

type Overrides = {
  id?: string;
  score?: number;
  alignment?: "HERO" | "VILLAIN";
  createdAt?: Date;
  completedAt?: Date | null;
  hiddenAt?: Date | null;
  season?: number;
};

/** Inserts a valid character row (with its session) and returns its id. */
async function insert(o: Overrides = {}): Promise<string> {
  const n = counter++;
  const id = o.id ?? n.toString(36).padStart(12, "0");
  const score = o.score ?? 300;
  const traitBonus = Math.max(0, score - 600);
  const statTotal = score - traitBonus;
  const base = Math.floor(statTotal / 6);
  const stats = [base, base, base, base, base, statTotal - 5 * base];
  const session = await testDb.prisma.generationSession.create({
    data: {
      tokenHash: randomBytes(32).toString("hex"),
      createdAt: new Date("2026-10-10T00:00:00Z"),
      expiresAt: new Date("2026-10-17T00:00:00Z"),
    },
  });
  await testDb.prisma.character.create({
    data: {
      id,
      sessionId: session.id,
      name: `Test Character ${n}`,
      alignment: o.alignment ?? "HERO",
      strength: stats[0]!,
      speed: stats[1]!,
      intelligence: stats[2]!,
      durability: stats[3]!,
      stamina: stats[4]!,
      luck: stats[5]!,
      powerId: "ember-touch",
      abilityId: "night-sight",
      weaponId: "rusty-dagger",
      companionId: "grumpy-cat",
      statTotal,
      traitBonus,
      score,
      rarity: rarityForScore(rulesV1, score).toUpperCase() as "COMMON",
      rulesVersion: 1,
      rulesHash: "test",
      season: o.season ?? 1,
      createdAt: o.createdAt ?? new Date("2026-10-10T00:00:00.000Z"),
      completedAt:
        o.completedAt === undefined ? new Date("2026-10-10T00:05:00.000Z") : o.completedAt,
      hiddenAt: o.hiddenAt ?? null,
    },
  });
  return id;
}

describe("findPublicCharacter", () => {
  it("returns a completed, visible character with public fields only", async () => {
    const id = await insert({ score: 349 });
    const character = await findPublicCharacter(testDb.prisma, rulesV1, id);
    expect(character).not.toBeNull();
    expect(character!.id).toBe(id);
    expect(character!.score).toBe(349);
    expect(character!.rarity).toBe(rarityForScore(rulesV1, 349));
    expect(Object.keys(character!).sort()).toEqual(
      [
        "alignment",
        "antiheroPath",
        "completedAt",
        "createdAt",
        "id",
        "name",
        "playerName",
        "rarity",
        "rulesVersion",
        "score",
        "season",
        "statTotal",
        "stats",
        "traitBonus",
        "traits",
      ].sort()
    );
    const raw = JSON.stringify(character);
    for (const secret of ["sessionId", "tokenHash", "idempotencyKey", "hiddenAt", "rulesHash"]) {
      expect(raw).not.toContain(secret);
    }
  });

  it.each([
    ["unfinished", { completedAt: null }],
    ["hidden by moderation", { hiddenAt: new Date("2026-10-10T01:00:00Z") }],
  ])("returns null for a %s character", async (_name, overrides: Overrides) => {
    const id = await insert(overrides);
    expect(await findPublicCharacter(testDb.prisma, rulesV1, id)).toBeNull();
  });

  it.each([
    "",
    "demo",
    "ABCDEFGHIJKL",
    "0000000000001",
    "00000000000",
    "zzzzzzzzzzzz",
    "' OR 1=1 --",
  ])("returns null for unknown or malformed id %j without querying unsafely", async (id) => {
    await insert();
    expect(await findPublicCharacter(testDb.prisma, rulesV1, id)).toBeNull();
  });
});

describe("leaderboardRank", () => {
  async function seedMixed() {
    const ids: string[] = [];
    // Equal scores and equal createdAt values, with ids where locale and byte order differ.
    const t = new Date("2026-10-10T00:00:00.000Z");
    ids.push(await insert({ id: "zz0000000000", score: 400, createdAt: t }));
    ids.push(await insert({ id: "aa0000000000", score: 400, createdAt: t, alignment: "VILLAIN" }));
    ids.push(await insert({ id: "a00000000000", score: 400, createdAt: t }));
    ids.push(await insert({ score: 400, createdAt: new Date(t.getTime() - 1) }));
    ids.push(await insert({ score: 500, alignment: "VILLAIN" }));
    ids.push(await insert({ score: 120 }));
    for (let i = 0; i < 12; i++) {
      ids.push(
        await insert({
          score: 200 + (i % 4) * 50,
          alignment: i % 2 ? "HERO" : "VILLAIN",
          createdAt: new Date(t.getTime() + (i % 3) * 1000),
        })
      );
    }
    await insert({ score: 680, completedAt: null }); // unfinished: never counted
    await insert({ score: 680, hiddenAt: new Date() }); // hidden: never counted
    await insert({ score: 680, season: 2 }); // other season: not on the current boards
    return ids;
  }

  it.each(["all", "heroes", "villains"] as Board[])(
    "equals the position in the full %s board (ties by createdAt, then byte-order id)",
    async (board) => {
      await seedMixed();
      const rows = await testDb.prisma.character.findMany({
        where: {
          completedAt: { not: null },
          hiddenAt: null,
          season: 1,
          ...(board === "heroes"
            ? { alignment: "HERO" }
            : board === "villains"
              ? { alignment: "VILLAIN" }
              : {}),
        },
      });
      const expected = sortLeaderboard(rows);
      for (const [i, row] of expected.entries()) {
        expect(await leaderboardRank(testDb.prisma, board, row)).toBe(i + 1);
      }
      // The tie-break is visible: same score and createdAt, ordered by id in byte order.
      if (board === "all") {
        const tied = expected.filter((r) => r.score === 400).map((r) => r.id);
        expect(tied.slice(1)).toEqual(["a00000000000", "aa0000000000", "zz0000000000"]);
      }
    }
  );

  it("matches the ranks the paginated listing assigns", async () => {
    await seedMixed();
    let cursor = null;
    for (;;) {
      const page = await listLeaderboard(testDb.prisma, { board: "all", cursor, limit: 4 });
      for (const entry of page.entries) {
        const row = await testDb.prisma.character.findUniqueOrThrow({ where: { id: entry.id } });
        expect(await leaderboardRank(testDb.prisma, "all", row)).toBe(entry.rank);
      }
      if (!page.next) break;
      cursor = page.next;
    }
  });

  it("returns null for characters not on the current boards", async () => {
    for (const overrides of [
      { completedAt: null },
      { hiddenAt: new Date() },
      { season: 2 },
    ] satisfies Overrides[]) {
      const id = await insert(overrides);
      const row = await testDb.prisma.character.findUniqueOrThrow({ where: { id } });
      expect(await leaderboardRank(testDb.prisma, "all", row)).toBeNull();
    }
  });

  it("returns null on the opposite side's board", async () => {
    const id = await insert({ alignment: "HERO" });
    const row = await testDb.prisma.character.findUniqueOrThrow({ where: { id } });
    expect(await leaderboardRank(testDb.prisma, "villains", row)).toBeNull();
    expect(await leaderboardRank(testDb.prisma, "heroes", row)).toBe(1);
  });

  it("uses a partial leaderboard index for the rank count", async () => {
    await seedMixed();
    const row = await testDb.prisma.character.findFirstOrThrow({ where: { score: 400 } });
    testDb.queries.length = 0;
    await leaderboardRank(testDb.prisma, "all", row);
    await leaderboardRank(testDb.prisma, "villains", row);
    const counts = testDb.queries.filter((q) => /COUNT/i.test(q.query));
    expect(counts.length).toBeGreaterThanOrEqual(1);

    const { Client } = await import("pg");
    const client = new Client({ connectionString: testDb.url });
    await client.connect();
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL enable_seqscan = off");
      for (const q of counts) {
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

describe("listLeaderboard for public pages", () => {
  it("returns an empty first page with no cursor when nothing is eligible", async () => {
    await insert({ completedAt: null });
    await insert({ hiddenAt: new Date() });
    for (const board of ["all", "heroes", "villains"] as Board[]) {
      const page = await listLeaderboard(testDb.prisma, { board, cursor: null, limit: 25 });
      expect(page.entries).toEqual([]);
      expect(page.next).toBeNull();
    }
  });

  it("ends with no cursor exactly at the last row", async () => {
    for (let i = 0; i < 6; i++) await insert({ score: 300 + i });
    const first = await listLeaderboard(testDb.prisma, { board: "all", cursor: null, limit: 3 });
    expect(first.next).not.toBeNull();
    const second = await listLeaderboard(testDb.prisma, {
      board: "all",
      cursor: first.next,
      limit: 3,
    });
    expect(second.entries.map((e) => e.rank)).toEqual([4, 5, 6]);
    expect(second.next).toBeNull();
  });

  it("continues from a cursor whose row has since been hidden (no duplicates, no skips)", async () => {
    for (let i = 0; i < 8; i++) await insert({ score: 300 + i });
    const first = await listLeaderboard(testDb.prisma, { board: "all", cursor: null, limit: 4 });
    await testDb.prisma.character.update({
      where: { id: first.entries.at(-1)!.id },
      data: { hiddenAt: new Date() },
    });
    const second = await listLeaderboard(testDb.prisma, {
      board: "all",
      cursor: first.next,
      limit: 4,
    });
    const rows = await testDb.prisma.character.findMany({
      where: { completedAt: { not: null }, hiddenAt: null },
    });
    const visible = sortLeaderboard(rows).map((r) => r.id);
    expect([...first.entries.slice(0, 3), ...second.entries].map((e) => e.id)).toEqual(visible);
  });
});
