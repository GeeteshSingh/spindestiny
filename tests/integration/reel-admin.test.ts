import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest, type NextResponse } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { REEL_REACTION_THRESHOLDS } from "@/config/reel-reactions";
import { createAdminApi } from "@/lib/admin/handlers";
import { ADMIN_COOKIE, upsertAdmin } from "@/lib/admin/service";
import { reelDashboard, renderDetail } from "@/lib/admin/reels-dashboard";
import { createApi, SESSION_COOKIE } from "@/lib/api/handlers";
import { InstagramError, type InstagramClient, type InstagramConfig } from "@/lib/instagram/client";
import { rulesV2 } from "@/lib/generation/rules-v2";
import { MemoryRateLimitStore } from "@/lib/rate-limit/memory-store";
import { processNextPublication } from "@/lib/publishing/service";
import type { ReelScript } from "@/lib/reels/script";
import { LocalVideoStore } from "@/lib/reels/storage";
import { processNextRender } from "@/lib/reels/worker";
import { loadServerConfig } from "@/lib/server/config";
import { seededRandom } from "../helpers/random";
import { syntheticMp4 } from "../helpers/mp4";
import { characterRow } from "../helpers/reel-fixtures";
import { createTestDatabase } from "./helpers/database";

/** Phase 14: the admin can run the whole reel pipeline through the admin API and pages' data. */

const ORIGIN = "http://localhost:3000";
const config = loadServerConfig({ NODE_ENV: "test" });
const IG: InstagramConfig = {
  userId: "17841400000000001",
  accessToken: "IGAAtesttokentesttokentesttoken123",
  apiVersion: "v25.0",
  publishingEnabled: true,
};

const fakeInstagram: InstagramClient = {
  verify: async () => ({ userId: IG.userId, username: "spindestiny" }),
  publishingQuota: async () => ({ used: 0, total: 100 }),
  createReelContainer: async ({ videoUrl }) => {
    if (!videoUrl.startsWith("https://")) throw new InstagramError("media", "not public");
    return "container-1";
  },
  containerStatus: async () => "FINISHED",
  publish: async () => "media-1",
  permalink: async () => "https://www.instagram.com/reel/media-1/",
};

let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
let clock: { now: Date };
let admin: ReturnType<typeof createAdminApi>;
let cookie: string;
let dir: string;
let store: LocalVideoStore;

beforeAll(async () => {
  testDb = await createTestDatabase();
  dir = await mkdtemp(join(tmpdir(), "sd-reel-admin-"));
  process.env.REEL_LOCAL_DIR = dir;
});
afterAll(async () => {
  await testDb?.drop();
  await rm(dir, { recursive: true, force: true });
  delete process.env.REEL_LOCAL_DIR;
});
beforeEach(async () => {
  await testDb.prisma.$executeRawUnsafe(
    'TRUNCATE "AuditEvent", "AdminSession", "AdminUser", "Publication", "PublishingSettings", "ReelRender", "Character", "GenerationSession" CASCADE'
  );
  clock = { now: new Date("2026-10-17T09:00:00.000Z") };
  store = new LocalVideoStore(dir);
  admin = createAdminApi(
    { db: testDb.prisma, config, rateLimitStore: new MemoryRateLimitStore(), now: () => clock.now },
    { instagram: fakeInstagram, config: IG }
  );
  await upsertAdmin(testDb.prisma, "ops@example.test", "correct horse battery staple");
  const res = await admin.login(
    post(
      "/api/admin/session",
      { email: "ops@example.test", password: "correct horse battery staple" },
      false
    )
  );
  cookie = `${ADMIN_COOKIE}=${res.cookies.get(ADMIN_COOKIE)!.value}`;
});

function post(path: string, body: unknown, signedIn = true) {
  return new NextRequest(`${ORIGIN}${path}`, {
    method: "POST",
    headers: {
      origin: ORIGIN,
      "content-type": "application/json",
      ...(signedIn ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });
}
const json = async (r: NextResponse | Response) => ({ status: r.status, body: await r.json() });
const seedFor = (predicate: (c: ReturnType<typeof characterRow>) => boolean) => {
  for (let s = 1; ; s++) if (predicate(characterRow(rulesV2, s))) return s;
};

async function completedCharacter(seed: number) {
  const api = createApi({
    db: testDb.prisma,
    config,
    rateLimitStore: new MemoryRateLimitStore(),
    now: () => clock.now,
    rng: seededRandom(seed),
    rules: rulesV2,
  });
  const started = await api.startSession(
    new NextRequest(`${ORIGIN}/api/sessions`, {
      method: "POST",
      body: JSON.stringify({ playerName: "Test Player" }),
      headers: { origin: ORIGIN, "idempotency-key": randomUUID() },
    })
  );
  const c = `${SESSION_COOKIE}=${started.cookies.get(SESSION_COOKIE)!.value}`;
  const done = await (
    await api.complete(
      new NextRequest(`${ORIGIN}/api/sessions/current/complete`, {
        method: "POST",
        headers: { origin: ORIGIN, cookie: c },
      })
    )
  ).json();
  return done.session.character.id as string;
}
const work = (fail?: string) =>
  processNextRender({
    db: testDb.prisma,
    now: () => clock.now,
    store,
    renderer: {
      render: async (_s, out) => {
        if (fail) throw new Error(fail);
        await writeFile(out, syntheticMp4());
        return { durationMs: 41_800 };
      },
    },
  });

describe("admin reel operations without touching the database (Phase 14)", () => {
  it("make a reel → inspect and download it → review status; retry a failed render", async () => {
    const hero = seedFor((c) => c.alignment === "HERO");
    const characterId = await completedCharacter(hero);

    // The dashboard lists the new character as a candidate.
    let data = await reelDashboard(testDb.prisma, IG, clock.now);
    expect(data.candidates.map((c) => c.id)).toContain(characterId);
    expect(data.sessions[0]).toMatchObject({
      status: "COMPLETED",
      revealed: 11,
      character: { id: characterId },
    });
    expect(JSON.stringify(data)).not.toMatch(/tokenHash|idempotencyKey|"sessionId"/);

    // Make reel; the first render fails, the admin sees why and retries.
    const requested = await json(
      await admin.requestReel(post("/api/admin/reels", { characterId }))
    );
    expect(requested.status).toBe(202);
    const renderId: string = requested.body.render.id;
    await testDb.prisma.reelRender.update({ where: { id: renderId }, data: { maxAttempts: 1 } }); // fail fast (test setup only)
    await work("chrome crashed");
    data = await reelDashboard(testDb.prisma, IG, clock.now);
    expect(data.renderQueue[0]).toMatchObject({
      id: renderId,
      status: "FAILED",
      failureReason: "chrome crashed",
    });
    const detail = await renderDetail(testDb.prisma, renderId);
    expect(detail!.events.map((e) => e.type)).toEqual([
      "VIDEO_RENDER_REQUESTED",
      "VIDEO_RENDER_FAILED",
    ]);
    expect(detail!.events[1]!.note).toMatch(/chrome crashed/);
    expect(
      (await admin.reelAction(post(`/api/admin/reels/${renderId}/retry`, {}), renderId, "retry"))
        .status
    ).toBe(200);
    expect(await work()).toMatchObject({ outcome: "succeeded" });

    // Inspect: video, reaction text, download.
    data = await reelDashboard(testDb.prisma, IG, clock.now);
    expect(data.ready[0]).toMatchObject({ id: renderId, eligible: true, durationMs: 41_800 });
    const full = await renderDetail(testDb.prisma, renderId);
    expect(full!.preview.reveals).toHaveLength(11);
    expect(full!.preview.hook.length).toBeGreaterThan(0);
    const url = `${ORIGIN}/api/admin/reels/${renderId}/video?download=1`;
    const download = await admin.reelVideo(new NextRequest(url, { headers: { cookie } }), renderId);
    expect(download.status).toBe(200);
    expect(download.headers.get("content-disposition")).toMatch(
      /^attachment; filename="spindestiny-reel-[0-9a-f]{8}\.mp4"$/
    );
    expect((await admin.reelVideo(new NextRequest(url), renderId)).status).toBe(401);

    // A file on local disk isn't reachable by Instagram: it can be downloaded, not published.
    const local = await json(
      await admin.queuePublication(post("/api/admin/publications", { renderId }))
    );
    expect(local).toMatchObject({ status: 409, body: { error: { code: "not_publishable" } } });
    expect(local.body.error.message).toMatch(/Blob storage/);
    // Once stored on Blob (public https) it can go to review.
    await testDb.prisma.reelRender.update({
      where: { id: renderId },
      data: { videoUrl: "https://store.public.blob.vercel-storage.com/r.mp4" },
    });
    expect(
      (await admin.queuePublication(post("/api/admin/publications", { renderId }))).status
    ).toBe(201);
    data = await reelDashboard(testDb.prisma, IG, clock.now);
    expect(data.review[0]).toMatchObject({ renderId, status: "PENDING_REVIEW" });
    expect(data.review[0]!.caption).toContain("#SpinDestiny");
  });

  it("approve → published shows in the history with its permalink; reject is final", async () => {
    const a = await completedCharacter(seedFor((c) => c.alignment === "HERO"));
    const b = await completedCharacter(seedFor((c) => c.alignment === "VILLAIN"));
    for (const id of [a, b]) await admin.requestReel(post("/api/admin/reels", { characterId: id }));
    await work();
    await work();
    // Pretend the files are on Blob (public https), as in production.
    await testDb.prisma.reelRender.updateMany({
      data: { videoUrl: "https://store.public.blob.vercel-storage.com/x.mp4" },
    });
    const renders = await testDb.prisma.reelRender.findMany({ orderBy: { createdAt: "asc" } });
    const pubs = [];
    for (const r of renders)
      pubs.push(
        (
          await json(
            await admin.queuePublication(post("/api/admin/publications", { renderId: r.id }))
          )
        ).body.publication.id as string
      );
    expect(
      (
        await admin.publicationAction(
          post(`/api/admin/publications/${pubs[0]}/approve`, {}),
          pubs[0]!,
          "approve"
        )
      ).status
    ).toBe(200);
    expect(
      (
        await admin.publicationAction(
          post(`/api/admin/publications/${pubs[1]}/reject`, {}),
          pubs[1]!,
          "reject"
        )
      ).status
    ).toBe(200);
    const deps = { db: testDb.prisma, now: () => clock.now, instagram: fakeInstagram, config: IG };
    await processNextPublication(deps);
    clock.now = new Date(clock.now.getTime() + 61_000);
    await processNextPublication(deps);

    const data = await reelDashboard(testDb.prisma, IG, clock.now);
    expect(data.history.map((p) => [p.status, p.permalink])).toEqual(
      expect.arrayContaining([
        ["PUBLISHED", "https://www.instagram.com/reel/media-1/"],
        ["REJECTED", null],
      ])
    );
    expect(data.publishedLast24h).toBe(1);
    expect(data.review).toHaveLength(0);
    const again = await json(
      await admin.publicationAction(
        post(`/api/admin/publications/${pubs[1]}/approve`, {}),
        pubs[1]!,
        "approve"
      )
    );
    expect(again).toMatchObject({ status: 409, body: { error: { code: "wrong_state" } } });
    const actions = (
      await testDb.prisma.auditEvent.findMany({ orderBy: { createdAt: "asc" } })
    ).map((e) => e.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        "reel.request",
        "publication.queue",
        "publication.approve",
        "publication.reject",
        "publication.published",
      ])
    );
  });

  it("reaction thresholds are configurable, validated, audited and used by new reels", async () => {
    const bad = await admin.publishingSettings(
      post("/api/admin/publishing/settings", {
        reactionThresholds: { ...REEL_REACTION_THRESHOLDS, weakTotal: 500, strongTotal: 400 },
      })
    );
    expect(bad.status).toBe(400);
    expect((await bad.json()).error.message).toMatch(/weak total must be below/);

    // Make "extremely weak" match everyone; pick a character no higher-priority rule matches.
    const thresholds = { ...REEL_REACTION_THRESHOLDS, weakTotal: 590, strongTotal: 600 };
    expect(
      (
        await admin.publishingSettings(
          post("/api/admin/publishing/settings", { reactionThresholds: thresholds })
        )
      ).status
    ).toBe(200);
    const seed = seedFor(
      (c) => c.alignment === "HERO" && c.rarity !== "LEGENDARY" && c.statTotal < 400
    );
    const characterId = await completedCharacter(seed);
    const companion = (
      await testDb.prisma.character.findUniqueOrThrow({ where: { id: characterId } })
    ).companionId;
    await admin.requestReel(post("/api/admin/reels", { characterId }));
    const script = (await testDb.prisma.reelRender.findFirstOrThrow())
      .script as unknown as ReelScript;
    const legendaryPet =
      rulesV2.traitWheels
        .find((w) => w.id === "companion")!
        .options.find((o) => o.id === companion)!.tier === "legendary";
    expect(
      script.reactionIds.some((id) => id.startsWith(legendaryPet ? "pet-carry:" : "weak:"))
    ).toBe(true);

    const data = await reelDashboard(testDb.prisma, IG, clock.now);
    expect(data.settings).toMatchObject({ thresholdsOverridden: true, thresholds });
    expect(
      (
        await admin.publishingSettings(
          post("/api/admin/publishing/settings", { reactionThresholds: null })
        )
      ).status
    ).toBe(200);
    expect((await reelDashboard(testDb.prisma, IG, clock.now)).settings).toMatchObject({
      thresholdsOverridden: false,
      thresholds: REEL_REACTION_THRESHOLDS,
    });
    const audits = await testDb.prisma.auditEvent.findMany({
      where: { action: "publishing.settings" },
    });
    expect(audits).toHaveLength(2);
    expect(JSON.stringify(audits[0]!.details)).toContain('"weakTotal":590');
  });

  it("render detail shows only that render's events", async () => {
    const a = await completedCharacter(seedFor((c) => c.alignment === "HERO"));
    const b = await completedCharacter(seedFor((c) => c.alignment === "VILLAIN"));
    const ra = (await json(await admin.requestReel(post("/api/admin/reels", { characterId: a }))))
      .body.render.id;
    await admin.requestReel(post("/api/admin/reels", { characterId: b }));
    const detail = await renderDetail(testDb.prisma, ra);
    expect(detail!.events).toHaveLength(1);
    expect(await renderDetail(testDb.prisma, randomUUID())).toBeNull();
  });
});
