import { randomUUID } from "node:crypto";
import { NextRequest, type NextResponse } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createAdminApi } from "@/lib/admin/handlers";
import { ADMIN_COOKIE, LOCKOUT_MS, currentAdmin, upsertAdmin } from "@/lib/admin/service";
import { createApi, SESSION_COOKIE } from "@/lib/api/handlers";
import { cryptoRandom } from "@/lib/generation/random";
import { rulesV2 } from "@/lib/generation/rules-v2";
import { MemoryRateLimitStore } from "@/lib/rate-limit/memory-store";
import { loadServerConfig } from "@/lib/server/config";
import { createTestDatabase } from "./helpers/database";

/** Phase 6: admin sign-in, sessions, moderation, reports and the audit log (ADR-027). */

const ORIGIN = "http://localhost:3000";
const EMAIL = "Moderator@Example.test";
const PASSWORD = "correct horse battery staple";

let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
let clock: { now: Date };
let admin: ReturnType<typeof createAdminApi>;
let game: ReturnType<typeof createApi>;

beforeAll(async () => {
  testDb = await createTestDatabase();
});
afterAll(async () => {
  await testDb?.drop();
});
beforeEach(async () => {
  await testDb.prisma.$executeRawUnsafe(
    'TRUNCATE "AuditEvent", "ModerationReport", "AdminSession", "AdminUser", "Character", "GenerationSession" CASCADE'
  );
  clock = { now: new Date("2026-10-13T06:00:00.000Z") };
  const config = loadServerConfig({ NODE_ENV: "test" });
  const store = new MemoryRateLimitStore();
  admin = createAdminApi({
    db: testDb.prisma,
    config,
    rateLimitStore: store,
    now: () => clock.now,
  });
  game = createApi({
    db: testDb.prisma,
    config,
    rateLimitStore: new MemoryRateLimitStore(),
    now: () => clock.now,
    rng: cryptoRandom,
    rules: rulesV2,
  });
  await upsertAdmin(testDb.prisma, EMAIL, PASSWORD);
});

type Init = {
  body?: unknown;
  rawBody?: string;
  contentType?: string;
  cookie?: string;
  headers?: Record<string, string>;
  ip?: string;
};
function request(method: string, path: string, init: Init = {}) {
  const body = init.rawBody ?? (init.body === undefined ? undefined : JSON.stringify(init.body));
  return new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers: {
      origin: ORIGIN,
      "x-real-ip": init.ip ?? "198.51.100.30",
      ...(body !== undefined ? { "content-type": init.contentType ?? "application/json" } : {}),
      ...(init.cookie ? { cookie: `${ADMIN_COOKIE}=${init.cookie}` } : {}),
      ...init.headers,
    },
    body,
  });
}
const json = async (r: NextResponse | Response) => ({
  status: r.status,
  body: await r.json(),
  headers: r.headers,
});
async function signIn(password = PASSWORD, ip?: string) {
  const res = await admin.login(
    request("POST", "/api/admin/session", { body: { email: EMAIL, password }, ip })
  );
  return { res, cookie: res.cookies.get(ADMIN_COOKIE)?.value, ...(await json(res)) };
}
async function completedCharacter(): Promise<string> {
  const started = await game.startSession(
    request("POST", "/api/sessions", {
      body: { playerName: "Test Player" },
      headers: { "idempotency-key": randomUUID() },
    })
  );
  const token = started.cookies.get(SESSION_COOKIE)!.value;
  const headers = { origin: ORIGIN, cookie: `${SESSION_COOKIE}=${token}` };
  const done = await json(
    await game.complete(
      new NextRequest(`${ORIGIN}/api/sessions/current/complete`, { method: "POST", headers })
    )
  );
  if (done.body.session.character) return done.body.session.character.id;
  // An Antihero needs its path before it is completed and public.
  const chosen = await json(
    await game.antiheroPath(
      new NextRequest(`${ORIGIN}/api/sessions/current/antihero-path`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ path: "save" }),
      })
    )
  );
  return chosen.body.session.character.id;
}
const auditActions = async () =>
  (await testDb.prisma.auditEvent.findMany({ orderBy: { createdAt: "asc" } })).map((e) => e.action);
const setVisibility = (id: string, cookie: string | undefined, body: unknown, init: Init = {}) =>
  admin.setVisibility(
    request("POST", `/api/admin/characters/${id}/visibility`, { body, cookie, ...init }),
    id
  );

// ---------------------------------------------------------------------------

describe("sign-in", () => {
  it("issues a strict, HttpOnly cookie, stores only its hash and audits the login", async () => {
    const { status, cookie, res } = await signIn();
    expect(status).toBe(200);
    expect(cookie).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const attributes = res.cookies.get(ADMIN_COOKIE)!;
    expect(attributes).toMatchObject({ httpOnly: true, sameSite: "strict", path: "/" });
    const session = await testDb.prisma.adminSession.findFirstOrThrow();
    expect(session.tokenHash).not.toBe(cookie);
    expect(JSON.stringify(session)).not.toContain(cookie!);
    expect(await auditActions()).toEqual(["admin.login"]);
    const stored = await testDb.prisma.adminUser.findFirstOrThrow();
    expect(stored.email).toBe(EMAIL.toLowerCase());
    expect(stored.passwordHash).toMatch(/^scrypt\$/);
    expect(stored.passwordHash).not.toContain(PASSWORD);
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    const wrong = await signIn("wrong password entirely");
    const unknown = await json(
      await admin.login(
        request("POST", "/api/admin/session", {
          body: { email: "nobody@example.test", password: PASSWORD },
        })
      )
    );
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(unknown.body).toEqual(wrong.body);
    expect(await auditActions()).toEqual(["admin.login.failed", "admin.login.failed"]);
    const unknownEvent = await testDb.prisma.auditEvent.findFirstOrThrow({
      where: { adminId: null },
    });
    expect(JSON.stringify(unknownEvent)).not.toContain("nobody@example.test");
  });

  it("locks the account after 5 failures for 15 minutes, then allows the right password", async () => {
    for (let i = 0; i < 5; i++) expect((await signIn(`wrong-${i}-password`)).status).toBe(401);
    expect((await signIn()).status).toBe(401); // locked, even with the right password
    clock.now = new Date(clock.now.getTime() + LOCKOUT_MS + 1);
    expect((await signIn()).status).toBe(200);
  });

  it("rate limits sign-in attempts per IP (429 + Retry-After)", async () => {
    const statuses: number[] = [];
    let retry: string | null = null;
    for (let i = 0; i < 11; i++) {
      const r = await signIn(`wrong-${i}-password`, "203.0.113.9");
      statuses.push(r.status);
      if (r.status === 429) retry = r.headers.get("retry-after");
    }
    expect(statuses.at(-1)).toBe(429);
    expect(Number(retry)).toBeGreaterThan(0);
  });

  it("rejects cross-site and non-JSON sign-in requests", async () => {
    const cross = await admin.login(
      request("POST", "/api/admin/session", {
        body: { email: EMAIL, password: PASSWORD },
        headers: { origin: "https://evil.example" },
      })
    );
    expect(cross.status).toBe(403);
    const form = await admin.login(
      request("POST", "/api/admin/session", {
        rawBody: `email=${EMAIL}&password=x`,
        contentType: "application/x-www-form-urlencoded",
      })
    );
    expect(form.status).toBe(415);
  });
});

describe("sessions", () => {
  const deps = () => ({ db: testDb.prisma, now: () => clock.now });

  it("expire after 8 hours", async () => {
    const { cookie } = await signIn();
    expect(await currentAdmin(deps(), cookie)).not.toBeNull();
    clock.now = new Date(clock.now.getTime() + 8 * 3_600_000);
    expect(await currentAdmin(deps(), cookie)).toBeNull();
  });

  it("are revoked on sign-out (audited) and when the admin is disabled", async () => {
    const { cookie } = await signIn();
    const out = await admin.logout(request("DELETE", "/api/admin/session", { cookie }));
    expect(out.status).toBe(200);
    expect(await currentAdmin(deps(), cookie)).toBeNull();
    expect(await auditActions()).toEqual(["admin.login", "admin.logout"]);

    const second = await signIn();
    await testDb.prisma.adminUser.updateMany({ data: { disabledAt: clock.now } });
    expect(await currentAdmin(deps(), second.cookie)).toBeNull();
  });

  it("ignore forged or oversized tokens", async () => {
    for (const token of ["x", "A".repeat(43), "A".repeat(500)])
      expect(await currentAdmin(deps(), token)).toBeNull();
  });
});

describe("moderation", () => {
  it("every mutation needs a signed-in admin, same origin, JSON and a strict body", async () => {
    const id = await completedCharacter();
    const { cookie } = await signIn();
    expect((await setVisibility(id, undefined, { hidden: true })).status).toBe(401);
    expect((await setVisibility(id, "forged-token", { hidden: true })).status).toBe(401);
    expect(
      (
        await setVisibility(
          id,
          cookie,
          { hidden: true },
          { headers: { origin: "https://evil.example" } }
        )
      ).status
    ).toBe(403);
    expect(
      (
        await setVisibility(id, cookie, undefined, {
          rawBody: "hidden=true",
          contentType: "application/x-www-form-urlencoded",
        })
      ).status
    ).toBe(415);
    expect((await setVisibility(id, cookie, { hidden: true, score: 680 })).status).toBe(400);
    expect(
      (await testDb.prisma.character.findUniqueOrThrow({ where: { id } })).hiddenAt
    ).toBeNull();
  });

  it("hiding removes the character from public pages and every board; unhiding restores it", async () => {
    const id = await completedCharacter();
    const { cookie } = await signIn();
    const board = async () =>
      (await json(await game.leaderboard(request("GET", "/api/leaderboards")))).body.entries.map(
        (e: { id: string }) => e.id
      );
    expect(await board()).toEqual([id]);

    expect((await setVisibility(id, cookie, { hidden: true, note: "test" })).status).toBe(200);
    expect((await game.character(request("GET", "/x"), id)).status).toBe(404);
    expect(await board()).toEqual([]);

    expect((await setVisibility(id, cookie, { hidden: false })).status).toBe(200);
    expect((await game.character(request("GET", "/x"), id)).status).toBe(200);
    expect(await board()).toEqual([id]);

    const events = await testDb.prisma.auditEvent.findMany({
      where: { targetId: id },
      orderBy: { createdAt: "asc" },
    });
    expect(events.map((e) => e.action)).toEqual(["character.hide", "character.unhide"]);
    expect(events.every((e) => e.adminId !== null && e.targetType === "character")).toBe(true);
  });

  it("refuses unknown, malformed and unfinished characters", async () => {
    const { cookie } = await signIn();
    for (const id of ["zzzzzzzzzzzz", "nope", "' OR 1=1"])
      expect((await setVisibility(id, cookie, { hidden: true })).status).toBe(404);
  });
});

describe("reports", () => {
  const report = (id: string, reason: unknown, ip = "198.51.100.40", init: Init = {}) =>
    admin.report(
      request("POST", `/api/characters/${id}/reports`, { body: { reason }, ip, ...init }),
      id
    );

  it("visitors can report public characters; no identity is stored", async () => {
    const id = await completedCharacter();
    expect((await report(id, "OFFENSIVE")).status).toBe(202);
    const row = await testDb.prisma.moderationReport.findFirstOrThrow();
    expect(row).toMatchObject({ characterId: id, reason: "OFFENSIVE", status: "OPEN" });
    expect(JSON.stringify(row)).not.toContain("198.51.100.40");
    expect((await report(id, "RUDE")).status).toBe(400);
    expect((await report("zzzzzzzzzzzz", "SPAM")).status).toBe(404);
    expect(
      (await report(id, "SPAM", undefined, { headers: { origin: "https://x.example" } })).status
    ).toBe(403);
  });

  it("limits reports to 5 per hour per IP", async () => {
    const id = await completedCharacter();
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await report(id, "SPAM", "203.0.113.50")).status);
    expect(statuses).toEqual([202, 202, 202, 202, 202, 429]);
  });

  it("hiding closes open reports as actioned; dismissing is audited", async () => {
    const a = await completedCharacter();
    await report(a, "SPAM");
    await report(a, "OFFENSIVE");
    const b = await completedCharacter();
    await report(b, "OTHER");
    const { cookie } = await signIn();

    await setVisibility(a, cookie, { hidden: true });
    expect(
      (await testDb.prisma.moderationReport.findMany({ where: { characterId: a } })).map(
        (r) => r.status
      )
    ).toEqual(["ACTIONED", "ACTIONED"]);

    const open = await testDb.prisma.moderationReport.findFirstOrThrow({
      where: { characterId: b },
    });
    const dismissed = await admin.dismissReport(
      request("POST", `/api/admin/reports/${open.id}/dismiss`, { body: {}, cookie }),
      open.id
    );
    expect(dismissed.status).toBe(200);
    expect(
      (await testDb.prisma.moderationReport.findUniqueOrThrow({ where: { id: open.id } })).status
    ).toBe("DISMISSED");
    expect(await auditActions()).toEqual(["admin.login", "character.hide", "report.dismiss"]);
    // Unknown or malformed report ids.
    for (const rid of [randomUUID(), "not-a-uuid"])
      expect(
        (
          await admin.dismissReport(
            request("POST", `/api/admin/reports/${rid}/dismiss`, { body: {}, cookie }),
            rid
          )
        ).status
      ).toBe(404);
  });
});

describe("audit log", () => {
  it("is insert-only at the database level", async () => {
    await signIn();
    await expect(
      testDb.prisma.$executeRawUnsafe(`UPDATE "AuditEvent" SET action = 'tampered'`)
    ).rejects.toThrow(/insert-only/);
    await expect(testDb.prisma.$executeRawUnsafe(`DELETE FROM "AuditEvent"`)).rejects.toThrow(
      /insert-only/
    );
    expect(await auditActions()).toEqual(["admin.login"]);
  });

  it("admin emails are stored lower-case (constraint)", async () => {
    await expect(
      testDb.prisma.$executeRawUnsafe(
        `INSERT INTO "AdminUser" (id, email, "passwordHash") VALUES (gen_random_uuid(), 'Upper@Example.test', 'x')`
      )
    ).rejects.toThrow(/AdminUser_email_lowercase_check/);
  });
});
