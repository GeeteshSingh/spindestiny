import { randomUUID } from "node:crypto";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest, type NextResponse } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createAdminApi } from "@/lib/admin/handlers";
import { ADMIN_COOKIE, upsertAdmin } from "@/lib/admin/service";
import { createApi, SESSION_COOKIE } from "@/lib/api/handlers";
import { runCleanup } from "@/lib/cron/handler";
import { cryptoRandom } from "@/lib/generation/random";
import { rulesForVersion } from "@/lib/generation/rules";
import { rulesV2 } from "@/lib/generation/rules-v2";
import { MemoryRateLimitStore } from "@/lib/rate-limit/memory-store";
import { matchesStoredCharacter, replayEvents } from "@/lib/reels/events";
import {
  RENDER_LEASE_MS,
  UNPUBLISHED_VIDEO_RETENTION_MS,
  claimNextRender,
  cleanupRenders,
  completeRender,
  requestRender,
} from "@/lib/reels/service";
import type { ReelScript } from "@/lib/reels/script";
import { LocalVideoStore, type VideoStore } from "@/lib/reels/storage";
import { processNextRender, type ReelRenderer } from "@/lib/reels/worker";
import { loadServerConfig } from "@/lib/server/config";
import { revealOrder } from "@/lib/sessions/view";
import { seededRandom } from "../helpers/random";
import { syntheticMp4 } from "../helpers/mp4";

const VIDEO_BYTES = syntheticMp4().length;
import { characterRow } from "../helpers/reel-fixtures";
import { createTestDatabase } from "./helpers/database";

/** Phase 12: authoritative spin events, reel render jobs, worker, storage and retention. */

const ORIGIN = "http://localhost:3000";
const EMAIL = "reels@example.test";
const PASSWORD = "correct horse battery staple";

let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
let clock: { now: Date };
let admin: ReturnType<typeof createAdminApi>;
let adminCookie: string;
let storeDir: string;
let store: LocalVideoStore;
const config = loadServerConfig({ NODE_ENV: "test" });

beforeAll(async () => {
  testDb = await createTestDatabase();
  storeDir = await mkdtemp(join(tmpdir(), "sd-reels-"));
  process.env.REEL_LOCAL_DIR = storeDir;
});
afterAll(async () => {
  await testDb?.drop();
  await rm(storeDir, { recursive: true, force: true });
  delete process.env.REEL_LOCAL_DIR;
});
beforeEach(async () => {
  await testDb.prisma.$executeRawUnsafe(
    'TRUNCATE "AuditEvent", "AdminSession", "AdminUser", "Character", "GenerationSession" CASCADE'
  );
  clock = { now: new Date("2026-10-15T09:00:00.000Z") };
  store = new LocalVideoStore(storeDir);
  admin = createAdminApi({
    db: testDb.prisma,
    config,
    rateLimitStore: new MemoryRateLimitStore(),
    now: () => clock.now,
  });
  await upsertAdmin(testDb.prisma, EMAIL, PASSWORD);
  const res = await admin.login(post("/api/admin/session", { email: EMAIL, password: PASSWORD }));
  adminCookie = res.cookies.get(ADMIN_COOKIE)!.value;
});

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(`${ORIGIN}${path}`, {
    method: "POST",
    headers: {
      origin: ORIGIN,
      "content-type": "application/json",
      "x-real-ip": "198.51.100.7",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}
const asAdmin = { cookie: () => `${ADMIN_COOKIE}=${adminCookie}` };
const json = async (r: NextResponse | Response) => ({ status: r.status, body: await r.json() });
const game = (seed?: number) =>
  createApi({
    db: testDb.prisma,
    config,
    rateLimitStore: new MemoryRateLimitStore(),
    now: () => clock.now,
    rng: seed === undefined ? cryptoRandom : seededRandom(seed),
    rules: rulesV2,
  });
const seedFor = (alignment: string) => {
  for (let s = 1; ; s++) if (characterRow(rulesV2, s).alignment === alignment) return s;
};

/** Plays a session through the public API; returns its cookie and the session id. */
async function play(
  options: { seed?: number; mode?: "reveal" | "skip"; path?: "save" | "destroy" } = {}
) {
  const api = game(options.seed);
  const started = await api.startSession(
    new NextRequest(`${ORIGIN}/api/sessions`, {
      method: "POST",
      body: JSON.stringify({ playerName: "Test Player" }),
      headers: { origin: ORIGIN, "idempotency-key": randomUUID(), "x-real-ip": "203.0.113.5" },
    })
  );
  const token = started.cookies.get(SESSION_COOKIE)!.value;
  const headers = { cookie: `${SESSION_COOKIE}=${token}` };
  if (options.mode === "skip") {
    await api.complete(post("/api/sessions/current/complete", {}, headers));
  } else {
    for (const wheel of revealOrder(rulesV2)) {
      clock.now = new Date(clock.now.getTime() + 2500);
      await api.reveal(post("/api/sessions/current/reveals", { wheel }, headers));
    }
  }
  if (options.path)
    await api.antiheroPath(
      post("/api/sessions/current/antihero-path", { path: options.path }, headers)
    );
  const session = await testDb.prisma.generationSession.findFirstOrThrow({
    orderBy: { createdAt: "desc" },
    include: { character: true },
  });
  return { api, headers, session, character: session.character! };
}
const eventsOf = (sessionId: string) =>
  testDb.prisma.spinEvent.findMany({ where: { sessionId }, orderBy: { seq: "asc" } });

/** A renderer that writes a small fake MP4 (no browser), or fails on demand. */
function fakeRenderer(
  opts: { fail?: string; durationMs?: number; onRender?: () => Promise<void> } = {}
) {
  const rendered: ReelScript[] = [];
  const renderer: ReelRenderer = {
    async render(script, outputPath) {
      rendered.push(script);
      await opts.onRender?.();
      if (opts.fail) throw new Error(opts.fail);
      await writeFile(outputPath, syntheticMp4({ durationMs: opts.durationMs ?? 41_800 }));
      return { durationMs: opts.durationMs ?? 41_800 };
    },
  };
  return { renderer, rendered };
}
const worker = (renderer: ReelRenderer, s: VideoStore = store) =>
  processNextRender({ db: testDb.prisma, now: () => clock.now, store: s, renderer });
const requestReel = async (characterId: string) =>
  json(
    await admin.requestReel(post("/api/admin/reels", { characterId }, { cookie: asAdmin.cookie() }))
  );
const reelDeps = () => ({ db: testDb.prisma, now: () => clock.now, site: "spindestiny.example" });

// ---------------------------------------------------------------------------

describe("event recording", () => {
  it("records one ordered event per server decision, in the reveal transactions", async () => {
    const { session, character } = await play({ seed: seedFor("HERO") });
    const events = await eventsOf(session.id);
    expect(events.map((e) => e.seq)).toEqual(events.map((_, i) => i + 1));
    expect(events.map((e) => e.type)).toEqual([
      "GENERATION_STARTED",
      ...Array(11).fill("ATTRIBUTE_REVEALED"),
      "CHARACTER_REVEALED",
    ]);
    expect(events.slice(1, 12).map((e) => e.wheel)).toEqual(revealOrder(rulesV2));
    expect(events.every((e) => e.characterId === character.id && e.rulesVersion === 2)).toBe(true);
    // Offsets follow the server clock.
    expect(events[1]!.offsetMs).toBe(BigInt(2500));
    expect(JSON.stringify(events, (_k, v) => (typeof v === "bigint" ? Number(v) : v))).not.toMatch(
      /198\.51|203\.0|tokenHash|idempotency/
    );
  });

  it("the stored event sequence recreates the stored character exactly", async () => {
    for (const options of [
      { seed: seedFor("HERO") },
      { seed: seedFor("VILLAIN"), mode: "skip" as const },
      { seed: seedFor("ANTIHERO"), path: "destroy" as const },
    ]) {
      const { session, character } = await play(options);
      const replay = replayEvents(await eventsOf(session.id), rulesForVersion);
      expect(replay.ok).toBe(true);
      if (replay.ok) expect(matchesStoredCharacter(replay.character, character)).toBe(true);
    }
  });

  it("records the Antihero choice once, before completion", async () => {
    const { session, api, headers } = await play({ seed: seedFor("ANTIHERO"), path: "save" });
    await api.antiheroPath(post("/api/sessions/current/antihero-path", { path: "save" }, headers));
    const types = (await eventsOf(session.id)).map((e) => e.type);
    expect(types.filter((t) => t === "ANTIHERO_PATH_CHOSEN")).toHaveLength(1);
    expect(types.slice(-2)).toEqual(["ANTIHERO_PATH_CHOSEN", "CHARACTER_REVEALED"]);
  });

  it("repeated, rejected and concurrent reveals never duplicate or skip an event", async () => {
    const api = game();
    const started = await api.startSession(
      new NextRequest(`${ORIGIN}/api/sessions`, {
        method: "POST",
        body: JSON.stringify({ playerName: "Test Player" }),
        headers: { origin: ORIGIN, "idempotency-key": randomUUID() },
      })
    );
    const headers = { cookie: `${SESSION_COOKIE}=${started.cookies.get(SESSION_COOKIE)!.value}` };
    const reveal = (wheel: string) =>
      api.reveal(post("/api/sessions/current/reveals", { wheel }, headers));
    expect((await reveal("speed")).status).toBe(409); // out of order: no event
    await Promise.all(Array.from({ length: 6 }, () => reveal("strength")));
    await reveal("strength");
    const session = await testDb.prisma.generationSession.findFirstOrThrow();
    const events = await eventsOf(session.id);
    expect(events.map((e) => `${e.seq}:${e.type}:${e.wheel}`)).toEqual([
      "1:GENERATION_STARTED:null",
      "2:ATTRIBUTE_REVEALED:strength",
    ]);
  });

  it("events are immutable; they are deleted only with their session", async () => {
    const { session } = await play({ mode: "skip", seed: seedFor("HERO") });
    await expect(
      testDb.prisma.$executeRawUnsafe(
        `UPDATE "SpinEvent" SET "offsetMs" = 1 WHERE "sessionId" = '${session.id}'`
      )
    ).rejects.toThrow(/immutable/);
    await testDb.prisma.generationSession.delete({ where: { id: session.id } });
    expect(await testDb.prisma.spinEvent.count({ where: { sessionId: session.id } })).toBe(0);
  });
});

describe("render requests", () => {
  it("queues one job per character and template version; repeats return the same job", async () => {
    const { character, session } = await play({ seed: seedFor("HERO") });
    const first = await requestReel(character.id);
    expect(first.status).toBe(202);
    expect(first.body).toMatchObject({ outcome: "queued", render: { status: "QUEUED" } });
    const again = await requestReel(character.id);
    expect(again).toMatchObject({
      status: 200,
      body: { outcome: "exists", render: { id: first.body.render.id } },
    });
    const raced = await Promise.all(
      Array.from({ length: 5 }, () => requestRender(reelDeps(), { characterId: character.id }))
    );
    expect(new Set(raced.map((r) => ("render" in r ? r.render.id : null)))).toEqual(
      new Set([first.body.render.id])
    );
    expect(await testDb.prisma.reelRender.count()).toBe(1);

    const render = await testDb.prisma.reelRender.findFirstOrThrow();
    const script = render.script as unknown as ReelScript;
    expect(script).toMatchObject({
      characterId: character.id,
      name: character.name,
      score: character.score,
    });
    expect(render.reactionIds).toEqual(script.reactionIds);
    const types = (await eventsOf(session.id)).map((e) => e.type);
    expect(types.slice(-2)).toEqual(["CHARACTER_REACTION_SELECTED", "VIDEO_RENDER_REQUESTED"]);
    const audit = await testDb.prisma.auditEvent.findMany({ where: { action: "reel.request" } });
    expect(audit).toHaveLength(1);
  });

  it("refuses characters without a verifiable event log, never inventing one", async () => {
    const { character, session } = await play({ seed: seedFor("HERO") });
    // A character from before Phase 12 has no events.
    await testDb.prisma.spinEvent.deleteMany({ where: { sessionId: session.id } });
    const legacy = await requestReel(character.id);
    expect(legacy.status).toBe(409);
    expect(legacy.body.error.code).toBe("not_eligible");

    const other = await play({ seed: seedFor("VILLAIN") });
    // A forged extra reveal after completion breaks the log.
    await testDb.prisma.spinEvent.create({
      data: {
        sessionId: other.session.id,
        seq: 14,
        type: "ATTRIBUTE_REVEALED",
        wheel: "luck",
        outcome: { kind: "stat", value: 100, band: "mythic" },
        offsetMs: BigInt(1),
        characterId: other.character.id,
        rulesVersion: 2,
        dedupeKey: "forged",
      },
    });
    const forged = await requestReel(other.character.id);
    expect(forged.status).toBe(409);
    expect(await testDb.prisma.reelRender.count()).toBe(0);
  });

  it("refuses unfinished, unknown and hidden characters", async () => {
    expect((await requestReel("zzzzzzzzzzzz")).status).toBe(404);
    expect((await requestReel("../etc")).status).toBe(404);
    const { character } = await play({ seed: seedFor("HERO") });
    await testDb.prisma.character.update({
      where: { id: character.id },
      data: { hiddenAt: clock.now },
    });
    expect((await requestReel(character.id)).status).toBe(409);
  });

  it("requires a same-origin, signed-in admin", async () => {
    const { character } = await play({ seed: seedFor("HERO") });
    expect(
      (await admin.requestReel(post("/api/admin/reels", { characterId: character.id }))).status
    ).toBe(401);
    const crossSite = await admin.requestReel(
      post(
        "/api/admin/reels",
        { characterId: character.id },
        { cookie: asAdmin.cookie(), origin: "https://evil.example" }
      )
    );
    expect(crossSite.status).toBe(403);
    expect(await testDb.prisma.reelRender.count()).toBe(0);
  });
});

describe("worker", () => {
  it("renders, stores the file and records a publishable result", async () => {
    const { character, session } = await play({ seed: seedFor("HERO") });
    await requestReel(character.id);
    const { renderer, rendered } = fakeRenderer();
    const step = await worker(renderer);
    expect(step).toMatchObject({ outcome: "succeeded", eligible: true });
    expect(rendered[0]!.characterId).toBe(character.id);
    const render = await testDb.prisma.reelRender.findFirstOrThrow();
    expect(render).toMatchObject({
      status: "SUCCEEDED",
      attempts: 1,
      sizeBytes: VIDEO_BYTES,
      durationMs: 41_800,
      eligible: true,
    });
    expect(render.videoUrl).toBe(`/api/admin/reels/${render.id}/video`);
    expect((await stat(store.pathFor(render.storageKey!))).size).toBe(VIDEO_BYTES);
    expect((await eventsOf(session.id)).at(-1)!.type).toBe("VIDEO_RENDER_COMPLETED");
    expect(await worker(renderer)).toEqual({ outcome: "idle" });

    // Admin-only preview, with range requests for seeking.
    const url = `${ORIGIN}/api/admin/reels/${render.id}/video`;
    expect((await admin.reelVideo(new NextRequest(url), render.id)).status).toBe(401);
    const full = await admin.reelVideo(
      new NextRequest(url, { headers: { cookie: asAdmin.cookie() } }),
      render.id
    );
    expect(full.status).toBe(200);
    expect(full.headers.get("content-type")).toBe("video/mp4");
    expect((await full.arrayBuffer()).byteLength).toBe(VIDEO_BYTES);
    const part = await admin.reelVideo(
      new NextRequest(url, { headers: { cookie: asAdmin.cookie(), range: "bytes=100-199" } }),
      render.id
    );
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe(`bytes 100-199/${VIDEO_BYTES}`);
    expect((await part.arrayBuffer()).byteLength).toBe(100);
  });

  it("rejects a video outside the platform limits before storing it (never publishable)", async () => {
    const { character } = await play({ seed: seedFor("HERO") });
    await requestReel(character.id);
    expect(await worker(fakeRenderer({ durationMs: 2000 }).renderer)).toMatchObject({
      outcome: "retrying",
    });
    const render = await testDb.prisma.reelRender.findFirstOrThrow();
    expect(render).toMatchObject({ status: "QUEUED", eligible: false, storageKey: null });
    expect(render.failureReason).toMatch(
      /^invalid_media: duration 2000 ms outside the platform limits/
    );
  });

  it("retries failures with backoff, then stops at the attempt limit; an admin can retry", async () => {
    const { character, session } = await play({ seed: seedFor("HERO") });
    await requestReel(character.id);
    const { renderer } = fakeRenderer({ fail: "chrome crashed at 203.0.113.9" });
    expect(await worker(renderer)).toMatchObject({ outcome: "retrying" });
    let render = await testDb.prisma.reelRender.findFirstOrThrow();
    expect(render).toMatchObject({ status: "QUEUED", attempts: 1 });
    expect(render.failureReason).not.toContain("203.0.113.9"); // redacted
    expect(await worker(renderer)).toEqual({ outcome: "idle" }); // backing off
    for (let attempt = 2; attempt <= 3; attempt++) {
      clock.now = new Date(clock.now.getTime() + 60 * 60_000);
      expect((await worker(renderer)).outcome).toBe(attempt < 3 ? "retrying" : "failed");
    }
    render = await testDb.prisma.reelRender.findFirstOrThrow();
    expect(render).toMatchObject({ status: "FAILED", attempts: 3, eligible: false });
    clock.now = new Date(clock.now.getTime() + 60 * 60_000);
    expect(await worker(renderer)).toEqual({ outcome: "idle" });
    expect(
      (await eventsOf(session.id)).filter((e) => e.type === "VIDEO_RENDER_FAILED")
    ).toHaveLength(3);

    const retry = await json(
      await admin.reelAction(
        post(`/api/admin/reels/${render.id}/retry`, {}, { cookie: asAdmin.cookie() }),
        render.id,
        "retry"
      )
    );
    expect(retry).toMatchObject({ status: 200, body: { render: { status: "QUEUED" } } });
    expect(await worker(fakeRenderer().renderer)).toMatchObject({ outcome: "succeeded" });
    const again = await admin.reelAction(
      post(`/api/admin/reels/${render.id}/retry`, {}, { cookie: asAdmin.cookie() }),
      render.id,
      "retry"
    );
    expect(again.status).toBe(409); // a succeeded render isn't retried
    expect(
      (await testDb.prisma.auditEvent.findMany({ where: { action: "reel.retry" } })).length
    ).toBe(1);
  });

  it("a crashed worker's job is taken over after its lease; the old worker can't finish it", async () => {
    const { character } = await play({ seed: seedFor("HERO") });
    await requestReel(character.id);
    const deps = { db: testDb.prisma, now: () => clock.now };
    const first = await claimNextRender(deps);
    expect(first).toMatchObject({ attempt: 1 });
    expect(await claimNextRender(deps)).toBeNull(); // leased
    clock.now = new Date(clock.now.getTime() + RENDER_LEASE_MS + 1);
    const second = await claimNextRender(deps);
    expect(second).toMatchObject({ id: first!.id, attempt: 2 });
    const stale = await completeRender(deps, first!, {
      storageKey: "reels/x.mp4",
      url: null,
      sizeBytes: 1,
      durationMs: 5000,
    });
    expect(stale).toEqual({ outcome: "stale" });
    expect((await testDb.prisma.reelRender.findFirstOrThrow()).status).toBe("RENDERING");
  });

  it("concurrent workers never render the same job twice", async () => {
    for (const alignment of ["HERO", "VILLAIN"]) {
      const { character } = await play({ seed: seedFor(alignment) });
      await requestReel(character.id);
    }
    const deps = { db: testDb.prisma, now: () => clock.now };
    const claims = await Promise.all(Array.from({ length: 6 }, () => claimNextRender(deps)));
    const ids = claims.filter(Boolean).map((c) => c!.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  it("cancelling during a render discards the result and its file", async () => {
    const { character } = await play({ seed: seedFor("HERO") });
    const { body } = await requestReel(character.id);
    const { renderer } = fakeRenderer({
      onRender: async () => {
        const res = await admin.reelAction(
          post(`/api/admin/reels/${body.render.id}/cancel`, {}, { cookie: asAdmin.cookie() }),
          body.render.id,
          "cancel"
        );
        expect(res.status).toBe(200);
      },
    });
    expect(await worker(renderer)).toMatchObject({ outcome: "stale" });
    const render = await testDb.prisma.reelRender.findFirstOrThrow();
    expect(render.status).toBe("CANCELLED");
    expect(render.storageKey).toBeNull();
  });

  it("the game keeps working when no renderer runs or the renderer is broken", async () => {
    const { character } = await play({ seed: seedFor("HERO") });
    await requestReel(character.id);
    await worker(fakeRenderer({ fail: "renderer unavailable" }).renderer);
    const next = await play({ seed: seedFor("VILLAIN"), mode: "skip" });
    expect(next.character.completedAt).not.toBeNull();
    expect((await testDb.prisma.reelRender.findFirstOrThrow()).status).toBe("QUEUED");
  });
});

describe("moderation and retention", () => {
  it("hiding a character cancels its queued render and makes its video unpublishable", async () => {
    const a = await play({ seed: seedFor("HERO") });
    const b = await play({ seed: seedFor("VILLAIN") });
    await requestReel(a.character.id);
    await worker(fakeRenderer().renderer); // a: succeeded
    await requestReel(b.character.id); // b: queued
    for (const id of [a.character.id, b.character.id])
      await admin.setVisibility(
        post(
          `/api/admin/characters/${id}/visibility`,
          { hidden: true },
          { cookie: asAdmin.cookie() }
        ),
        id
      );
    const renders = await testDb.prisma.reelRender.findMany({ orderBy: { createdAt: "asc" } });
    expect(renders.map((r) => [r.status, r.eligible])).toEqual([
      ["SUCCEEDED", false],
      ["CANCELLED", false],
    ]);
    // Retention deletes the hidden character's file immediately.
    const result = await cleanupRenders({ db: testDb.prisma, now: () => clock.now, store });
    expect(result.expired).toBe(1);
    const expired = await testDb.prisma.reelRender.findFirstOrThrow({
      where: { id: renders[0]!.id },
    });
    expect(expired).toMatchObject({
      status: "EXPIRED",
      storageKey: null,
      videoUrl: null,
      eligible: false,
    });
    await expect(stat(store.pathFor(renders[0]!.storageKey!))).rejects.toThrow();
  });

  it("deletes unpublished videos after 30 days and stale failed jobs; keeps rows on storage errors", async () => {
    const { character } = await play({ seed: seedFor("HERO") });
    await requestReel(character.id);
    await worker(fakeRenderer().renderer);
    const failing: VideoStore = {
      kind: "local",
      put: store.put.bind(store),
      delete: async () => {
        throw new Error("storage down");
      },
    };
    clock.now = new Date(clock.now.getTime() + UNPUBLISHED_VIDEO_RETENTION_MS + 1);
    expect(
      await cleanupRenders({ db: testDb.prisma, now: () => clock.now, store: failing })
    ).toMatchObject({ expired: 0, storageErrors: 1 });
    expect((await testDb.prisma.reelRender.findFirstOrThrow()).status).toBe("SUCCEEDED");
    expect(
      await cleanupRenders({ db: testDb.prisma, now: () => clock.now, store: null })
    ).toMatchObject({ expired: 0 });

    const res = await runCleanup(
      new NextRequest(`${ORIGIN}/api/cron/cleanup`, {
        headers: { authorization: `Bearer ${"s".repeat(40)}` },
      }),
      { db: testDb.prisma, secret: "s".repeat(40), now: () => clock.now, store }
    );
    expect((await json(res)).body.reels).toMatchObject({ expired: 1 });
    expect((await testDb.prisma.reelRender.findFirstOrThrow()).status).toBe("EXPIRED");
    // A new request after expiry renders it again from the same event log. (Service call:
    // the 8-hour admin session has itself expired after 30 days.)
    expect((await requestRender(reelDeps(), { characterId: character.id })).outcome).toBe(
      "requeued"
    );
  });
});

describe("database constraints (migration 20261015000000)", () => {
  it("reject inconsistent render rows and invalid events", async () => {
    const { character, session } = await play({ seed: seedFor("HERO"), mode: "skip" });
    const insert = (status: string, extra = "") =>
      testDb.prisma.$executeRawUnsafe(
        `INSERT INTO "ReelRender" (id, "characterId", "templateVersion", status, script, "updatedAt"${extra ? ", " + extra.split("=")[0] : ""})
         VALUES (gen_random_uuid(), '${character.id}', ${Math.floor(Math.random() * 1e6) + 10}, '${status}', '{}', now()${extra ? ", " + extra.split("=")[1] : ""})`
      );
    await expect(insert("SUCCEEDED")).rejects.toThrow(/ReelRender_succeeded_check/);
    await expect(insert("RENDERING")).rejects.toThrow(/ReelRender_lease_check/);
    await expect(insert("QUEUED", "eligible=true")).rejects.toThrow(/ReelRender_eligible_check/);
    await expect(insert("QUEUED", '"maxAttempts"=0')).rejects.toThrow(/ReelRender_attempts_check/);
    await expect(insert("QUEUED")).resolves.toBe(1);
    await expect(
      testDb.prisma.$executeRawUnsafe(
        `INSERT INTO "SpinEvent" (id, "sessionId", seq, type, "offsetMs", "characterId", "rulesVersion", "dedupeKey")
         VALUES (gen_random_uuid(), '${session.id}', 0, 'GENERATION_STARTED', 0, '${character.id}', 2, 'x')`
      )
    ).rejects.toThrow(/SpinEvent_seq_check/);
    await expect(
      testDb.prisma.$executeRawUnsafe(
        `INSERT INTO "SpinEvent" (id, "sessionId", seq, type, "offsetMs", "characterId", "rulesVersion", "dedupeKey")
         VALUES (gen_random_uuid(), '${session.id}', 99, 'GENERATION_STARTED', 0, '${character.id}', 2, 'started')`
      )
    ).rejects.toThrow(/Unique constraint|unique|duplicate/i);
  });
});
