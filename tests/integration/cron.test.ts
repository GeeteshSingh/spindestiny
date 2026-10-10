import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { authorised, runCleanup } from "@/lib/cron/handler";
import { createTestDatabase } from "./helpers/database";

/** Phase 11: scheduled retention cleanup endpoint. */

const SECRET = randomBytes(32).toString("base64url");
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

const call = (authorization?: string) =>
  runCleanup(
    new NextRequest("http://localhost/api/cron/cleanup", {
      headers: authorization ? { authorization } : {},
    }),
    { db: testDb.prisma, secret: SECRET, now: () => new Date("2026-12-31T00:00:00Z") }
  );

describe("cron cleanup", () => {
  // (Surrounding whitespace is trimmed by the Fetch Headers API before we see the value.)
  it.each([undefined, "Bearer wrong", `bearer ${SECRET}`, SECRET, `Bearer ${SECRET}x`])(
    "refuses %j",
    async (header) => {
      expect((await call(header)).status).toBe(401);
    }
  );

  it("refuses everything when no strong secret is configured", () => {
    expect(authorised(`Bearer ${SECRET}`, undefined)).toBe(false);
    expect(authorised("Bearer short", "short")).toBe(false);
  });

  it("with the secret: expires and deletes per the retention policy, never completed characters", async () => {
    const old = new Date("2026-10-01T00:00:00Z");
    const mk = (status: "OPEN" | "COMPLETED", completed: boolean) =>
      testDb.prisma.generationSession.create({
        data: {
          tokenHash: randomBytes(32).toString("hex"),
          status,
          createdAt: old,
          expiresAt: new Date(old.getTime() + 7 * 86_400_000),
          completedAt: completed ? old : null,
        },
      });
    const stale = await mk("OPEN", false);
    const done = await mk("COMPLETED", true);
    const res = await call(`Bearer ${SECRET}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, expired: 1, deleted: 1 });
    expect(
      await testDb.prisma.generationSession.findUnique({ where: { id: stale.id } })
    ).toBeNull();
    expect(
      await testDb.prisma.generationSession.findUnique({ where: { id: done.id } })
    ).not.toBeNull();
  });
});
