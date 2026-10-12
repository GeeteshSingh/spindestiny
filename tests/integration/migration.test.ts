import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generateCharacter, type GeneratedCharacter } from "@/lib/generation/generate";
import { rulesV1 } from "@/lib/generation/rules-v1";
import { rarityForScore } from "@/lib/generation/scoring";
import { sortLeaderboard } from "@/lib/leaderboard/order";
import { seededRandom, spread } from "../helpers/random";

/**
 * Phase 2 database gate. Creates two throwaway databases (target + shadow) on the
 * server in TEST_DATABASE_URL, applies the migrations with `prisma migrate deploy`,
 * verifies indexes, constraints, drift and ordering, then drops both databases.
 * Never touches any other database.
 */

const ROOT = join(import.meta.dirname, "../..");
const PRISMA = join(ROOT, "node_modules", ".bin", "prisma");
const DB_PREFIX = "sd_test_";
const HOSTILE_ICU_LOCALE = "da";

const adminUrl = process.env.TEST_DATABASE_URL;
if (!adminUrl) {
  throw new Error(
    "TEST_DATABASE_URL is required (a Postgres URL whose user can CREATE DATABASE, e.g. " +
      "postgresql://spindestiny:spindestiny_dev@localhost:5434/postgres)."
  );
}

const suffix = randomBytes(4).toString("hex");
const dbName = `${DB_PREFIX}${suffix}`;
const shadowName = `${DB_PREFIX}${suffix}_shadow`;
const urlFor = (name: string) => {
  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  return url.toString();
};
const dbUrl = urlFor(dbName);
const prismaEnv = { ...process.env, DATABASE_URL: dbUrl, SHADOW_DATABASE_URL: urlFor(shadowName) };

const admin = new Client({ connectionString: adminUrl });
const db = new Client({ connectionString: dbUrl });
let migrateOutput = "";

beforeAll(async () => {
  await admin.connect();
  // Deliberately locale-sensitive default collation (Danish ICU sorts "aa" after "z"),
  // so any ordering that silently depends on the database default fails here.
  await admin.query(
    `CREATE DATABASE "${dbName}" TEMPLATE template0 ENCODING 'UTF8'
     LOCALE_PROVIDER icu ICU_LOCALE '${HOSTILE_ICU_LOCALE}' LOCALE 'en_US.utf8'`
  );
  await admin.query(`CREATE DATABASE "${shadowName}"`);
  migrateOutput = execFileSync(PRISMA, ["migrate", "deploy", "--config", "prisma/config.ts"], {
    cwd: ROOT,
    env: prismaEnv,
    encoding: "utf8",
  });
  await db.connect();
});

afterAll(async () => {
  await db.end().catch(() => {});
  for (const name of [dbName, shadowName]) {
    if (!name.startsWith(DB_PREFIX)) throw new Error(`refusing to drop ${name}`);
    await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  }
  await admin.end();
});

// ---------------------------------------------------------------------------

let idCounter = 1;
const nextId = () => (idCounter++).toString(36).padStart(12, "0");

type Row = Record<string, unknown>;

async function insertSession(overrides: Row = {}): Promise<string> {
  const row = {
    tokenHash: randomBytes(32).toString("hex"),
    createdAt: new Date("2026-10-10T00:00:00Z"),
    expiresAt: new Date("2026-10-17T00:00:00Z"),
    ...overrides,
  };
  const { rows } = await db.query(
    `INSERT INTO "GenerationSession" (id, "tokenHash", "createdAt", "expiresAt")
     VALUES (gen_random_uuid(), $1, $2, $3) RETURNING id`,
    [row.tokenHash, row.createdAt, row.expiresAt]
  );
  return rows[0].id as string;
}

function rowFromGenerated(c: GeneratedCharacter): Row {
  return {
    name: c.name,
    alignment: c.alignment.toUpperCase(),
    ...c.stats,
    powerId: c.traits.power.optionId,
    abilityId: c.traits.ability.optionId,
    weaponId: c.traits.weapon.optionId,
    companionId: c.traits.companion.optionId,
    statTotal: c.statTotal,
    traitBonus: c.traitBonus,
    score: c.score,
    rarity: c.rarity.toUpperCase(),
    rulesVersion: c.rulesVersion,
    rulesHash: c.rulesHash,
  };
}

/** A valid row with the given score, built without the generator. */
function rowWithScore(score: number): Row {
  const traitBonus = Math.max(0, score - 600);
  const [strength, speed, intelligence, durability, stamina, luck] = spread(score - traitBonus, 6);
  return {
    name: "Captain Ashveil the Unbending",
    alignment: "HERO",
    strength,
    speed,
    intelligence,
    durability,
    stamina,
    luck,
    powerId: "ember-touch",
    abilityId: "night-sight",
    weaponId: "rusty-dagger",
    companionId: "grumpy-cat",
    statTotal: score - traitBonus,
    traitBonus,
    score,
    rarity: rarityForScore(rulesV1, score).toUpperCase(),
    rulesVersion: 1,
    rulesHash: "test",
  };
}

const COLUMNS = [
  "id",
  "sessionId",
  "name",
  "alignment",
  "strength",
  "speed",
  "intelligence",
  "durability",
  "stamina",
  "luck",
  "powerId",
  "abilityId",
  "weaponId",
  "companionId",
  "statTotal",
  "traitBonus",
  "score",
  "rarity",
  "rulesVersion",
  "rulesHash",
  "createdAt",
  "completedAt",
  "hiddenAt",
] as const;

async function insertCharacter(row: Row): Promise<string> {
  const full: Row = {
    id: nextId(),
    sessionId: row.sessionId ?? (await insertSession()),
    createdAt: new Date("2026-10-10T00:00:00Z"),
    completedAt: null,
    hiddenAt: null,
    ...row,
  };
  const cols = COLUMNS.map((c) => `"${c}"`).join(", ");
  const params = COLUMNS.map((_, i) => `$${i + 1}`).join(", ");
  await db.query(
    `INSERT INTO "Character" (${cols}) VALUES (${params})`,
    COLUMNS.map((c) => full[c])
  );
  return full.id as string;
}

async function expectRejected(promise: Promise<unknown>, code: string, constraint?: string) {
  const error = (await promise.then(
    () => null,
    (e: unknown) => e
  )) as { code?: string; constraint?: string } | null;
  expect(error, "insert should have been rejected").not.toBeNull();
  expect(error!.code).toBe(code);
  if (constraint) expect(error!.constraint).toBe(constraint);
}

// ---------------------------------------------------------------------------

describe("migration on a fresh database", () => {
  it("applies all migrations in order", async () => {
    expect(migrateOutput).toMatch(/20261010000000_init/);
    const { rows } = await db.query(
      `SELECT migration_name, finished_at FROM _prisma_migrations ORDER BY migration_name`
    );
    expect(rows.map((r) => r.migration_name)).toEqual([
      "20261010000000_init",
      "20261011000000_character_id_collation",
      "20261012000000_alignment_antihero",
      "20261012000100_antihero_path",
      "20261013000000_admin_moderation_audit",
      "20261014000000_consent_record",
      "20261015000000_spin_events_reel_renders",
      "20261016000000_publishing",
      "20261017000000_reaction_thresholds",
      "20261018000000_owner_analytics",
      "20261019000000_player_name",
    ]);
    expect(rows.every((r) => r.finished_at !== null)).toBe(true);
  });

  it("schema, migrations and database have no drift", () => {
    // Always pass --config: without it Prisma 7.10 exits 0 without diffing.
    const result = spawnSync(
      PRISMA,
      [
        "migrate",
        "diff",
        "--config",
        "prisma/config.ts",
        "--from-migrations",
        "prisma/migrations",
        "--to-schema",
        "prisma/schema.prisma",
        "--exit-code",
      ],
      { cwd: ROOT, env: prismaEnv, encoding: "utf8" }
    );
    expect(result.stdout + result.stderr).toMatch(/Loaded Prisma config/);
    expect(result.stdout + result.stderr).toMatch(/No difference detected/);
    expect(result.status).toBe(0);
  });

  it("database matches the schema (introspection diff)", () => {
    const result = spawnSync(
      PRISMA,
      [
        "migrate",
        "diff",
        "--config",
        "prisma/config.ts",
        "--from-config-datasource",
        "--to-schema",
        "prisma/schema.prisma",
        "--exit-code",
      ],
      { cwd: ROOT, env: prismaEnv, encoding: "utf8" }
    );
    expect(result.stdout + result.stderr).toMatch(/No difference detected/);
    expect(result.status).toBe(0);
  });
});

describe("partial leaderboard indexes", () => {
  it("exist with the approved order and eligibility predicate", async () => {
    const { rows } = await db.query(
      `SELECT indexname, indexdef FROM pg_indexes
       WHERE tablename = 'Character' AND indexname LIKE 'character_board_%' ORDER BY indexname`
    );
    const defs = Object.fromEntries(rows.map((r) => [r.indexname, r.indexdef as string]));
    const predicate = `WHERE (("completedAt" IS NOT NULL) AND ("hiddenAt" IS NULL))`;
    expect(defs.character_board_all).toContain(`(season, score DESC, "createdAt", id)`);
    expect(defs.character_board_all).toContain(predicate);
    expect(defs.character_board_side).toContain(`(season, alignment, score DESC, "createdAt", id)`);
    expect(defs.character_board_side).toContain(predicate);
  });

  it("are partial at the catalog level (pg_index.indpred is set)", async () => {
    const { rows } = await db.query(
      `SELECT c.relname, i.indpred IS NOT NULL AS partial
       FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
       WHERE c.relname LIKE 'character_board_%'`
    );
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.partial)).toBe(true);
  });

  it("are usable by the leaderboard queries", async () => {
    await db.query("BEGIN");
    try {
      await db.query("SET LOCAL enable_seqscan = off");
      const all = await db.query(
        `EXPLAIN SELECT id FROM "Character"
         WHERE season = 1 AND "completedAt" IS NOT NULL AND "hiddenAt" IS NULL
         ORDER BY score DESC, "createdAt" ASC, id ASC LIMIT 25`
      );
      expect(all.rows.map((r) => r["QUERY PLAN"]).join("\n")).toMatch(/character_board_all/);
      const side = await db.query(
        `EXPLAIN SELECT id FROM "Character"
         WHERE season = 1 AND alignment = 'VILLAIN' AND "completedAt" IS NOT NULL AND "hiddenAt" IS NULL
         ORDER BY score DESC, "createdAt" ASC, id ASC LIMIT 25`
      );
      expect(side.rows.map((r) => r["QUERY PLAN"]).join("\n")).toMatch(/character_board_side/);
    } finally {
      await db.query("ROLLBACK");
    }
  });
});

describe("CHECK constraints", () => {
  it("accept a valid character", async () => {
    await insertCharacter(rowWithScore(338));
  });

  it("accept every score 6–680 with its v1 rarity", async () => {
    await db.query("BEGIN");
    try {
      for (let score = 6; score <= 680; score++) await insertCharacter(rowWithScore(score));
    } finally {
      await db.query("ROLLBACK");
    }
  });

  it.each<[string, Row, string]>([
    ["a stat of 0", { strength: 0, statTotal: 337 - 0 }, "Character_stats_range_check"],
    ["a stat of 101", { luck: 101 }, "Character_stats_range_check"],
    [
      "statTotal that isn't the sum of stats",
      { statTotal: 300, score: 300 },
      "Character_stat_total_check",
    ],
    [
      "a score that isn't statTotal + traitBonus",
      { score: 339, rarity: "UNCOMMON" },
      "Character_score_check",
    ],
    [
      "a trait bonus above 80",
      { traitBonus: 81, score: 390, rarity: "RARE" },
      "Character_trait_bonus_check",
    ],
    ["Uncommon at score 309", { rarity: "UNCOMMON" }, "Character_rarity_v1_check"],
    ["an uppercase id", { id: "ABCDEFGHIJKL" }, "Character_id_format_check"],
    ["an 11-character id", { id: "abcdefghijk" }, "Character_id_format_check"],
    ["rulesVersion 0", { rulesVersion: 0 }, "Character_versions_check"],
    [
      "completedAt before createdAt",
      { completedAt: new Date("2026-10-09T00:00:00Z") },
      "Character_completed_after_created_check",
    ],
  ])("reject %s", async (_name, change, constraint) => {
    const base = rowWithScore(309);
    const row = { ...base, ...change };
    // Keep the row otherwise consistent so only the intended constraint fails.
    if (change.strength !== undefined) {
      row.statTotal =
        (base.statTotal as number) - (base.strength as number) + (change.strength as number);
      row.score = row.statTotal;
    }
    if (change.luck !== undefined) {
      row.statTotal = (base.statTotal as number) - (base.luck as number) + (change.luck as number);
      row.score = row.statTotal;
      row.rarity = rarityForScore(rulesV1, row.score as number).toUpperCase();
    }
    await expectRejected(insertCharacter(row), "23514", constraint);
  });

  it("enforce the score range of 6–680", async () => {
    const row = { ...rowWithScore(680), traitBonus: 80, statTotal: 600 };
    await insertCharacter(row);
    await expectRejected(insertCharacter({ ...row, traitBonus: 81, score: 681 }), "23514");
  });

  it("only check v1 rarity thresholds for rules version 1", async () => {
    await insertCharacter({ ...rowWithScore(309), rulesVersion: 2, rarity: "EPIC" });
  });

  it("reject a second character for the same session", async () => {
    const sessionId = await insertSession();
    await insertCharacter({ ...rowWithScore(300), sessionId });
    await expectRejected(insertCharacter({ ...rowWithScore(300), sessionId }), "23505");
  });

  it("reject a session that expires before it starts", async () => {
    await expectRejected(
      insertSession({ expiresAt: new Date("2026-10-09T00:00:00Z") }),
      "23514",
      "GenerationSession_expiry_check"
    );
  });

  it("accept 1,000 characters produced by the generation engine", async () => {
    const rng = seededRandom(77);
    await db.query("BEGIN");
    try {
      for (let i = 0; i < 1000; i++) {
        await insertCharacter(rowFromGenerated(generateCharacter(rulesV1, rng)));
      }
    } finally {
      await db.query("ROLLBACK");
    }
  });
});

describe("id ordering contract (ADR-021)", () => {
  // Valid ids (12 lowercase base36) on which Danish collation and byte order disagree.
  const hostileIds = [
    "zz0000000000",
    "aa0000000000",
    "ab0000000000",
    "a00000000000",
    "z00000000000",
    "0aa000000000",
    "yy0000000000",
  ];
  const byteOrder = [...hostileIds].sort(); // JavaScript code-unit order

  it("runs on a database whose default collation is locale-sensitive", async () => {
    const { rows } = await db.query(
      `SELECT datlocprovider, daticulocale FROM pg_database WHERE datname = current_database()`
    );
    expect(rows[0]).toEqual({ datlocprovider: "i", daticulocale: HOSTILE_ICU_LOCALE });
  });

  it("the test database really would reorder ids under its default collation", async () => {
    // Sensitivity check: proves this fixture can detect a collation mismatch.
    const { rows } = await db.query(
      `SELECT x FROM unnest($1::text[]) AS t(x) ORDER BY x`, // database default collation
      [hostileIds]
    );
    expect(rows.map((r) => r.x)).not.toEqual(byteOrder);
  });

  it('declares "Character"."id" with the C collation', async () => {
    const { rows } = await db.query(
      `SELECT c.collname FROM pg_attribute a
       JOIN pg_collation c ON c.oid = a.attcollation
       WHERE a.attrelid = '"Character"'::regclass AND a.attname = 'id'`
    );
    expect(rows).toEqual([{ collname: "C" }]);
  });

  it("uses the C collation for id in the primary key and both leaderboard indexes", async () => {
    const { rows } = await db.query(
      `SELECT ic.relname AS index, coll.collname
       FROM pg_index i
       JOIN pg_class ic ON ic.oid = i.indexrelid
       JOIN LATERAL unnest(i.indkey::int2[], i.indcollation::oid[]) AS k(attnum, coll_oid) ON true
       JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum
       JOIN pg_collation coll ON coll.oid = k.coll_oid
       WHERE i.indrelid = '"Character"'::regclass AND a.attname = 'id'
       ORDER BY ic.relname`
    );
    expect(rows).toEqual([
      { index: "Character_pkey", collname: "C" },
      { index: "character_board_all", collname: "C" },
      { index: "character_board_side", collname: "C" },
    ]);
  });

  it("orders hostile ids exactly like the TypeScript comparator", async () => {
    await db.query(`DELETE FROM "Character"`);
    const createdAt = new Date("2026-10-10T00:00:00Z");
    const completedAt = new Date("2026-10-11T00:00:00Z");
    for (const id of hostileIds) {
      await insertCharacter({ ...rowWithScore(400), id, createdAt, completedAt });
    }
    const entries = hostileIds.map((id) => ({ id, score: 400, createdAt }));
    const { rows } = await db.query(
      `SELECT id FROM "Character"
       WHERE season = 1 AND "completedAt" IS NOT NULL AND "hiddenAt" IS NULL
       ORDER BY score DESC, "createdAt" ASC, id ASC`
    );
    expect(rows.map((r) => r.id)).toEqual(byteOrder);
    expect(rows.map((r) => r.id)).toEqual(sortLeaderboard(entries).map((e) => e.id));
  });

  it("keyset pagination over tied ids follows the same order", async () => {
    // Phase 3 contract: (score DESC, createdAt ASC, id ASC) keyset predicate.
    const pageSize = 2;
    const seen: string[] = [];
    let cursor: { score: number; createdAt: Date; id: string } | null = null;
    for (;;) {
      const params: unknown[] = [pageSize];
      let where = `season = 1 AND "completedAt" IS NOT NULL AND "hiddenAt" IS NULL`;
      if (cursor) {
        params.push(cursor.score, cursor.createdAt, cursor.id);
        where += ` AND (score < $2 OR (score = $2 AND ("createdAt" > $3
                   OR ("createdAt" = $3 AND id > $4))))`;
      }
      const { rows } = await db.query(
        `SELECT id, score, "createdAt" FROM "Character" WHERE ${where}
         ORDER BY score DESC, "createdAt" ASC, id ASC LIMIT $1`,
        params
      );
      if (rows.length === 0) break;
      seen.push(...rows.map((r) => r.id as string));
      const last = rows.at(-1)!;
      cursor = { score: last.score, createdAt: last.createdAt, id: last.id };
    }
    expect(seen).toEqual(byteOrder);
  });
});

describe("leaderboard ordering in SQL", () => {
  it("matches the TypeScript comparator and ignores completedAt", async () => {
    await db.query(`DELETE FROM "Character"`);
    const rng = seededRandom(5);
    const entries: { id: string; score: number; createdAt: Date }[] = [];
    // Many ties on score and createdAt; ids mix digits and letters.
    for (let i = 0; i < 200; i++) {
      const score = 300 + rng.int(0, 4);
      const createdAt = new Date(Date.UTC(2026, 9, 1 + rng.int(0, 3)));
      const half = () =>
        rng
          .int(0, 36 ** 6)
          .toString(36)
          .padStart(6, "0");
      const id = half() + half();
      if (entries.some((e) => e.id === id)) continue;
      // completedAt deliberately unrelated to createdAt order.
      const completedAt = new Date(Date.UTC(2026, 9, 10 + rng.int(0, 5)));
      await insertCharacter({ ...rowWithScore(score), id, createdAt, completedAt });
      entries.push({ id, score, createdAt });
    }
    const { rows } = await db.query(
      `SELECT id FROM "Character"
       WHERE season = 1 AND "completedAt" IS NOT NULL AND "hiddenAt" IS NULL
       ORDER BY score DESC, "createdAt" ASC, id ASC`
    );
    expect(rows.map((r) => r.id)).toEqual(sortLeaderboard(entries).map((e) => e.id));
  });

  it("excludes unfinished and hidden characters", async () => {
    await db.query(`DELETE FROM "Character"`);
    const completed = await insertCharacter({
      ...rowWithScore(500),
      completedAt: new Date("2026-10-11T00:00:00Z"),
    });
    await insertCharacter({ ...rowWithScore(600) }); // unfinished
    await insertCharacter({
      ...rowWithScore(650),
      completedAt: new Date("2026-10-11T00:00:00Z"),
      hiddenAt: new Date("2026-10-12T00:00:00Z"),
    });
    const { rows } = await db.query(
      `SELECT id FROM "Character"
       WHERE season = 1 AND "completedAt" IS NOT NULL AND "hiddenAt" IS NULL
       ORDER BY score DESC, "createdAt" ASC, id ASC`
    );
    expect(rows.map((r) => r.id)).toEqual([completed]);
  });
});

describe("generated Prisma client", () => {
  it("writes and reads a generated character on the migrated database", async () => {
    const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });
    try {
      const generated = generateCharacter(rulesV1, seededRandom(123));
      const id = nextId();
      const created = await prisma.character.create({
        data: {
          id,
          name: generated.name,
          alignment: generated.alignment === "hero" ? "HERO" : "VILLAIN",
          ...generated.stats,
          powerId: generated.traits.power.optionId,
          abilityId: generated.traits.ability.optionId,
          weaponId: generated.traits.weapon.optionId,
          companionId: generated.traits.companion.optionId,
          statTotal: generated.statTotal,
          traitBonus: generated.traitBonus,
          score: generated.score,
          rarity: generated.rarity.toUpperCase() as "COMMON",
          rulesVersion: generated.rulesVersion,
          rulesHash: generated.rulesHash,
          session: {
            create: {
              tokenHash: randomBytes(32).toString("hex"),
              expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
            },
          },
        },
        include: { session: true },
      });
      expect(created.session.status).toBe("OPEN");
      expect(created.session.revealed).toEqual([]);
      expect(created.season).toBe(1);
      expect(created.completedAt).toBeNull();
      const read = await prisma.character.findUniqueOrThrow({ where: { id } });
      expect(read.score).toBe(generated.score);
      expect(read.rulesHash).toBe(generated.rulesHash);
    } finally {
      await prisma.$disconnect();
    }
  });
});
