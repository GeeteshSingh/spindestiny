import { randomUUID } from "node:crypto";
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Character } from "@prisma/client";
import { NextRequest } from "next/server";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ReelFrame } from "@/components/reel-video/reel-frame";
import { AUTO_PUBLISH_CONFIRMATION } from "@/config/publishing";
import { REEL_REACTION_RULES, REEL_REACTION_THRESHOLDS } from "@/config/reel-reactions";
import { STAT_FALLBACKS, STAT_REACTIONS } from "@/config/reactions";
import { reactionBand } from "@/lib/client/reactions";
import { createAdminApi } from "@/lib/admin/handlers";
import { ADMIN_COOKIE, upsertAdmin } from "@/lib/admin/service";
import { reelDashboard } from "@/lib/admin/reels-dashboard";
import { createApi, SESSION_COOKIE } from "@/lib/api/handlers";
import { describeTrait } from "@/lib/characters/public-view";
import { rulesV2 } from "@/lib/generation/rules-v2";
import type { TraitWheelId } from "@/lib/generation/rules-schema";
import {
  InstagramError,
  type ContainerStatus,
  type ErrorKind,
  type InstagramClient,
  type InstagramConfig,
} from "@/lib/instagram/client";
import { MemoryRateLimitStore } from "@/lib/rate-limit/memory-store";
import {
  approvePublication,
  checkCredentials,
  processNextPublication,
  queueRender,
  retryPublication,
  runSelection,
  updateSettings,
  type PublishDeps,
} from "@/lib/publishing/service";
import { checkAssets } from "@/lib/reels/assets";
import { reelTimeline, type ReelScript } from "@/lib/reels/script";
import { requestRender } from "@/lib/reels/service";
import type { VideoStore } from "@/lib/reels/storage";
import { processNextRender, type ReelRenderer } from "@/lib/reels/worker";
import { loadServerConfig } from "@/lib/server/config";
import { revealOrder } from "@/lib/sessions/view";
import { syntheticMp4 } from "../helpers/mp4";
import { seededRandom } from "../helpers/random";
import { characterRow } from "../helpers/reel-fixtures";
import { createTestDatabase } from "./helpers/database";

/**
 * Phase 15: end-to-end automation of the reel pipeline with synthetic fixtures and
 * mocked platform responses. Real: the game API, event log, replay, reactions, render
 * jobs, media validation, storage records, selection, review, the publisher state
 * machine, admin API and audit. Substituted: headless Chrome (a renderer that renders
 * the real `ReelFrame` to HTML and writes a synthetic MP4), Vercel Blob (a recording
 * store with https URLs) and Instagram (a scripted fake). Nothing here contacts Meta.
 */

const ORIGIN = "http://localhost:3000";
const SITE = "spindestiny.example";
const config = loadServerConfig({ NODE_ENV: "test" });
const IG: InstagramConfig = {
  userId: "17841400000000001",
  accessToken: "IGAAtesttokentesttokentesttoken123",
  apiVersion: "v25.0",
  publishingEnabled: true,
};

class FakeInstagram implements InstagramClient {
  calls: { op: string; at: number; payload?: unknown }[] = [];
  statuses: ContainerStatus[] = [];
  failNext: Partial<Record<string, ErrorKind>> = {};
  constructor(private readonly clock: () => Date) {}
  private record(op: string, payload?: unknown) {
    this.calls.push({ op, at: this.clock().getTime(), payload });
    const kind = this.failNext[op];
    if (kind) {
      delete this.failNext[op];
      throw new InstagramError(kind, `fake ${kind}`, kind === "auth" ? 190 : undefined);
    }
  }
  async verify() {
    this.record("verify");
    return { userId: IG.userId, username: "spindestiny" };
  }
  async publishingQuota() {
    this.record("quota");
    return { used: 0, total: 100 };
  }
  async createReelContainer(input: { videoUrl: string; caption: string }) {
    this.record("create", input);
    return `container-${this.count("create")}`;
  }
  async containerStatus(id: string) {
    this.record("status", id);
    return this.statuses.shift() ?? "FINISHED";
  }
  async publish(id: string) {
    this.record("publish", id);
    return `media-${id}`;
  }
  async permalink(id: string) {
    return `https://www.instagram.com/reel/${id}/`;
  }
  count(op: string) {
    return this.calls.filter((c) => c.op === op).length;
  }
}

let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
let clock: { now: Date };
let ig: FakeInstagram;
let deps: PublishDeps;
let adminId: string;
let stored: string[];

/** A Blob-like store that records what it stores. */
const store = (): VideoStore => ({
  kind: "blob",
  put: async (key) => {
    stored.push(key);
    const url = `https://store.public.blob.vercel-storage.com/${key}`;
    return { storageKey: url, url, sizeBytes: syntheticMp4().length };
  },
  delete: async () => {},
});

beforeAll(async () => {
  testDb = await createTestDatabase();
});
afterAll(async () => {
  await testDb?.drop();
});
beforeEach(async () => {
  await testDb.prisma.$executeRawUnsafe(
    'TRUNCATE "AuditEvent", "AdminSession", "AdminUser", "Publication", "PublishingSettings", "ReelRender", "Character", "GenerationSession" CASCADE'
  );
  clock = { now: new Date("2026-10-18T09:00:00.000Z") };
  ig = new FakeInstagram(() => clock.now);
  deps = { db: testDb.prisma, now: () => clock.now, instagram: ig, config: IG };
  stored = [];
  adminId = (await upsertAdmin(testDb.prisma, "e2e@example.test", "correct horse battery staple"))
    .id;
  await updateSettings(deps, adminId, { minSelectionScore: 0, dailyLimit: 3 });
});

// --- Helpers ------------------------------------------------------------------

const tick = (ms: number) => (clock.now = new Date(clock.now.getTime() + ms));
const tierOf = (c: Character, wheel: TraitWheelId) =>
  describeTrait(rulesV2, wheel, c[`${wheel}Id` as "powerId"]).tier;
const findSeed = (predicate: (c: Character) => boolean) => {
  for (let s = 1; s < 200_000; s++) if (predicate(characterRow(rulesV2, s))) return s;
  throw new Error("no seed");
};
const game = (seed: number) =>
  createApi({
    db: testDb.prisma,
    config,
    rateLimitStore: new MemoryRateLimitStore(),
    now: () => clock.now,
    rng: seededRandom(seed),
    rules: rulesV2,
  });
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new NextRequest(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

/** A visitor plays one character wheel by wheel through the public API. */
async function play(seed: number, visitor: Record<string, string> = {}) {
  const api = game(seed);
  const started = await api.startSession(
    new NextRequest(`${ORIGIN}/api/sessions`, {
      method: "POST",
      body: JSON.stringify({ playerName: "Test Player" }),
      headers: { origin: ORIGIN, "idempotency-key": randomUUID(), ...visitor },
    })
  );
  const token = started.cookies.get(SESSION_COOKIE)!.value;
  const headers = { cookie: `${SESSION_COOKIE}=${token}`, ...visitor };
  for (const wheel of revealOrder(rulesV2)) {
    tick(2500);
    expect(
      (await api.reveal(post("/api/sessions/current/reveals", { wheel }, headers))).status
    ).toBe(200);
  }
  const character = await testDb.prisma.character.findFirstOrThrow({
    orderBy: { createdAt: "desc" },
  });
  if (character.alignment === "ANTIHERO")
    await api.antiheroPath(
      post("/api/sessions/current/antihero-path", { path: "destroy" }, headers)
    );
  return {
    api,
    token,
    headers,
    character: await testDb.prisma.character.findUniqueOrThrow({ where: { id: character.id } }),
  };
}

const decode = (html: string) =>
  html
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

/** Renders the real composition at key frames to HTML, then writes a (synthetic) MP4. */
function frameRenderer(
  frames: Map<string, string[]>,
  mp4 = (ms: number) => syntheticMp4({ durationMs: ms })
): ReelRenderer {
  return {
    async render(script, out) {
      const t = reelTimeline(script);
      const at = (f: number) =>
        decode(renderToStaticMarkup(createElement(ReelFrame, { script, frame: f })));
      const landings = t.scenes.flatMap((s) =>
        s.kind === "reveal" ? [at(s.from + s.spin + 12)] : []
      );
      const card = t.scenes.find((s) => s.kind === "card")!;
      const verdict = t.scenes.find((s) => s.kind === "verdict")!;
      frames.set(script.characterId, [
        at(0),
        ...landings,
        at(card.from + 100),
        at(verdict.from + 90),
        at(t.durationInFrames - 1),
      ]);
      const ms = Math.round((t.durationInFrames / t.fps) * 1000);
      await writeFile(out, mp4(ms));
      return { durationMs: ms };
    },
  };
}

async function reel(characterId: string, renderer?: ReelRenderer) {
  const frames = new Map<string, string[]>();
  const requested = await requestRender(
    { db: testDb.prisma, now: () => clock.now, site: SITE },
    { characterId }
  );
  const step = await processNextRender({
    db: testDb.prisma,
    now: () => clock.now,
    store: store(),
    renderer: renderer ?? frameRenderer(frames),
  });
  const render = await testDb.prisma.reelRender.findFirstOrThrow({ where: { characterId } });
  return {
    requested,
    step,
    render,
    script: render.script as unknown as ReelScript,
    frames: frames.get(characterId) ?? [],
  };
}

/** Steps the publisher until nothing is due, advancing a minute between idle steps. */
async function publishSteps(max = 10) {
  for (let i = 0; i < max; i++) {
    const s = await processNextPublication(deps);
    if (s.outcome === "idle" && s.reason !== "nothing_due") return s;
    if (s.outcome === "idle" || s.outcome === "deferred") tick(61_000);
  }
}

/** Stat reveals, lowest value first. */
const statReveals = (script: ReelScript) =>
  script.reveals
    .filter((r) => r.kind === "stat")
    .sort((a, b) => Number(a.display) - Number(b.display));
/** Every catalogue line a stat with this value may get (its band's specific lines and fallbacks). */
const bandLines = (r: ReelScript["reveals"][number]) => {
  const band = reactionBand(Number(r.display));
  return [...(STAT_REACTIONS[r.wheel as "luck"]?.[band] ?? []), ...STAT_FALLBACKS[band]];
};

const verdictRule = (script: ReelScript) =>
  REEL_REACTION_RULES.find((r) => r.templates.some((t) => t.id === script.reactionIds[1]));

// --- Scenarios -------------------------------------------------------------------

describe("Phase 15: reel pipeline end to end", () => {
  it("1. weak stats produce a suitable sarcastic reaction", async () => {
    const seed = findSeed(
      (c) =>
        c.statTotal <= REEL_REACTION_THRESHOLDS.weakTotal &&
        c.rarity !== "LEGENDARY" &&
        !["rare", "legendary"].includes(tierOf(c, "companion"))
    );
    const { character } = await play(seed);
    const { script } = await reel(character.id);
    expect(verdictRule(script)?.category).toBe("extremely_weak");
    const rule = REEL_REACTION_RULES.find((r) => r.id === "extremely_weak")!;
    expect(
      rule.templates.map((t) =>
        t.text.replace("{name}", character.name).replace("{score}", String(character.score))
      )
    ).toContain(script.verdict[0]);
    // The weakest stat's caption comes from the lines for its (low) band.
    const weakest = statReveals(script).at(0)!;
    expect(["abysmal", "weak"]).toContain(reactionBand(Number(weakest.display)));
    expect(bandLines(weakest)).toContain(weakest.reaction);
  });

  it("2. high stats produce a suitable praising reaction", async () => {
    const seed = findSeed((c) => c.rarity === "LEGENDARY");
    const { character } = await play(seed);
    const { script } = await reel(character.id);
    expect(["overpowered", "high_strength", "extremely_fast"]).toContain(
      verdictRule(script)?.category
    );
    expect(script.verdict[0]).toMatch(/final boss|nerf|warning label/);
    expect(script.rarity).toBe("legendary");
    // The strongest stat's caption comes from the lines for its (high) band.
    const strongest = statReveals(script).at(-1)!;
    expect(["strong", "elite"]).toContain(reactionBand(Number(strongest.display)));
    expect(bandLines(strongest)).toContain(strongest.reaction);
  });

  it("3. a rare pet combined with weak stats triggers a contextual reaction", async () => {
    const seed = findSeed(
      (c) =>
        tierOf(c, "companion") === "rare" &&
        c.statTotal <= REEL_REACTION_THRESHOLDS.weakTotal + 60 &&
        c.rarity !== "LEGENDARY"
    );
    const { character } = await play(seed);
    const { script } = await reel(character.id);
    expect(verdictRule(script)?.id).toBe("legendary_pet_weak_stats");
    const companion = describeTrait(rulesV2, "companion", character.companionId).label;
    expect(script.verdict[0]).toMatch(new RegExp(`${companion}|sidekick`));
  });

  it("4. the final video matches the authoritative character data", async () => {
    const { character } = await play(findSeed((c) => c.alignment === "ANTIHERO"));
    const { step, render, frames } = await reel(character.id);
    expect(step).toMatchObject({ outcome: "succeeded", eligible: true });
    expect(render).toMatchObject({ status: "SUCCEEDED", durationMs: expect.any(Number) });
    // Each landing frame shows the stored value for that wheel, in the recorded order.
    const order = revealOrder(rulesV2);
    const landings = frames.slice(1, 1 + order.length);
    order.forEach((wheel, i) => {
      const expected =
        wheel === "alignment"
          ? "Antihero"
          : (rulesV2.stats as readonly string[]).includes(wheel)
            ? String(character[wheel as "luck"])
            : describeTrait(rulesV2, wheel as TraitWheelId, character[`${wheel}Id` as "powerId"])
                .label;
      expect(landings[i], wheel).toContain(`>${expected}<`);
    });
    const card = frames.at(-3)!;
    expect(card).toContain(character.name);
    expect(card).toContain(`>${character.score}<`);
    for (const stat of rulesV2.stats) expect(card).toContain(`>${character[stat]}<`);
    for (const w of rulesV2.traitWheels)
      expect(card).toContain(
        describeTrait(rulesV2, w.id, character[`${w.id}Id` as "powerId"]).label
      );
    expect(card).toContain("Destroyer"); // the recorded Antihero path
    expect(frames.at(-1)).toContain(SITE);
  });

  it("5. a renderer outage does not break gameplay", async () => {
    const first = await play(findSeed((c) => c.alignment === "HERO"));
    const down: ReelRenderer = {
      render: async () => {
        throw new Error("connect ECONNREFUSED renderer");
      },
    };
    const { step } = await reel(first.character.id, down);
    expect(step.outcome).toBe("retrying");
    // Visitors keep playing, browsing characters and leaderboards meanwhile.
    const second = await play(findSeed((c) => c.alignment === "VILLAIN"));
    expect(second.character.completedAt).not.toBeNull();
    const page = await second.api.character(
      new NextRequest(`${ORIGIN}/api/characters/${second.character.id}`),
      second.character.id
    );
    expect(page.status).toBe(200);
    expect(
      (await second.api.leaderboard(new NextRequest(`${ORIGIN}/api/leaderboards?board=all`))).status
    ).toBe(200);
    for (let i = 0; i < 2; i++) {
      tick(60 * 60_000);
      await processNextRender({
        db: testDb.prisma,
        now: () => clock.now,
        store: store(),
        renderer: down,
      });
    }
    expect((await testDb.prisma.reelRender.findFirstOrThrow()).status).toBe("FAILED");
    expect(stored).toEqual([]);
    expect(await runSelection({ ...deps, site: SITE })).toMatchObject({ queued: 0 });
  });

  it("6. duplicate events do not generate duplicate reels", async () => {
    const { api, headers, character } = await play(findSeed((c) => c.alignment === "HERO"));
    const before = await testDb.prisma.spinEvent.count();
    await Promise.all(
      revealOrder(rulesV2).map((wheel) =>
        api.reveal(post("/api/sessions/current/reveals", { wheel }, headers))
      )
    );
    await Promise.all(
      [1, 2, 3].map(() => api.complete(post("/api/sessions/current/complete", {}, headers)))
    );
    expect(await testDb.prisma.spinEvent.count()).toBe(before);
    const site = { db: testDb.prisma, now: () => clock.now, site: SITE };
    await Promise.all(
      [1, 2, 3, 4, 5].map(() => requestRender(site, { characterId: character.id }))
    );
    await updateSettings(deps, adminId, { autoRenderPerDay: 5 });
    await runSelection({ ...deps, site: SITE });
    await runSelection({ ...deps, site: SITE });
    expect(await testDb.prisma.reelRender.count({ where: { characterId: character.id } })).toBe(1);
    const events = await testDb.prisma.spinEvent.findMany({
      where: { type: "VIDEO_RENDER_REQUESTED" },
    });
    expect(events).toHaveLength(1);
  });

  it("7. invalid media is rejected before publishing", async () => {
    const { character } = await play(findSeed((c) => c.alignment === "VILLAIN"));
    const frames = new Map<string, string[]>();
    const broken = frameRenderer(frames, (ms) =>
      syntheticMp4({ durationMs: ms, fastStart: false, videoCodec: "vp09" })
    );
    const { step, render } = await reel(character.id, broken);
    expect(step.outcome).toBe("retrying");
    expect(render.failureReason).toMatch(
      /^invalid_media: .*not fast start.*unsupported video codec vp09/
    );
    expect(render).toMatchObject({ status: "QUEUED", eligible: false, storageKey: null });
    expect(stored).toEqual([]); // never uploaded
    expect(await runSelection({ ...deps, site: SITE })).toMatchObject({ queued: 0 });
    expect(await queueRender(deps, adminId, render.id)).toEqual({
      outcome: "refused",
      reason: "not_publishable",
    });
    expect(ig.calls).toEqual([]);
  });

  it("8. an upload processing delay is handled correctly", async () => {
    const { character } = await play(findSeed((c) => c.alignment === "HERO"));
    await reel(character.id);
    await runSelection({ ...deps, site: SITE });
    await approvePublication(
      deps,
      adminId,
      (await testDb.prisma.publication.findFirstOrThrow()).id
    );
    ig.statuses = ["IN_PROGRESS", "IN_PROGRESS", "IN_PROGRESS", "FINISHED"];
    await publishSteps(12);
    const statusCalls = ig.calls.filter((c) => c.op === "status");
    expect(statusCalls).toHaveLength(4);
    for (let i = 1; i < statusCalls.length; i++)
      expect(statusCalls[i]!.at - statusCalls[i - 1]!.at).toBeGreaterThanOrEqual(60_000);
    const publish = ig.calls.find((c) => c.op === "publish")!;
    expect(publish.at).toBeGreaterThanOrEqual(statusCalls[3]!.at); // only after FINISHED
    expect(ig.count("publish")).toBe(1);
    expect((await testDb.prisma.publication.findFirstOrThrow()).status).toBe("PUBLISHED");
  });

  it("9. invalid credentials do not cause a false success message", async () => {
    const { character } = await play(findSeed((c) => c.alignment === "HERO"));
    await reel(character.id);
    await runSelection({ ...deps, site: SITE });
    await approvePublication(
      deps,
      adminId,
      (await testDb.prisma.publication.findFirstOrThrow()).id
    );
    ig.failNext.create = "auth";
    expect(await processNextPublication(deps)).toMatchObject({ outcome: "paused", reason: "auth" });
    const p = await testDb.prisma.publication.findFirstOrThrow();
    expect(p.status).not.toBe("PUBLISHED");
    expect(p.mediaId).toBeNull();
    expect(p.publishedAt).toBeNull();
    expect(
      await testDb.prisma.auditEvent.count({ where: { action: "publication.published" } })
    ).toBe(0);
    // The admin sees an error, not "connected", and the dashboard says it's paused.
    const admin = createAdminApi(
      {
        db: testDb.prisma,
        config,
        rateLimitStore: new MemoryRateLimitStore(),
        now: () => clock.now,
      },
      { instagram: ig, config: IG }
    );
    const login = await admin.login(
      post("/api/admin/session", {
        email: "e2e@example.test",
        password: "correct horse battery staple",
      })
    );
    const cookie = `${ADMIN_COOKIE}=${login.cookies.get(ADMIN_COOKIE)!.value}`;
    ig.failNext.verify = "auth";
    const check = await admin.publishingAction(
      post("/api/admin/publishing/check-credentials", {}, { cookie }),
      "check-credentials"
    );
    expect(check.status).toBe(409);
    expect(await check.json()).not.toHaveProperty("ok");
    const dash = await reelDashboard(testDb.prisma, IG, clock.now);
    expect(dash.settings.pausedReason).toMatch(/^instagram_auth/);
    expect(dash.history[0]).toMatchObject({ status: "UPLOAD_PENDING", permalink: null });
  });

  it("10. a duplicate publishing request does not republish content", async () => {
    const { character } = await play(findSeed((c) => c.alignment === "VILLAIN"));
    const { render } = await reel(character.id);
    await runSelection({ ...deps, site: SITE });
    const p = await testDb.prisma.publication.findFirstOrThrow();
    await approvePublication(deps, adminId, p.id);
    await publishSteps();
    expect((await testDb.prisma.publication.findFirstOrThrow()).status).toBe("PUBLISHED");
    expect(await approvePublication(deps, adminId, p.id)).toEqual({
      outcome: "refused",
      reason: "wrong_state",
    });
    expect(await retryPublication(deps, adminId, p.id)).toEqual({
      outcome: "refused",
      reason: "wrong_state",
    });
    expect(await queueRender(deps, adminId, render.id)).toEqual({
      outcome: "refused",
      reason: "duplicate",
    });
    await Promise.all([1, 2, 3, 4].map(() => processNextPublication(deps)));
    tick(86_400_000);
    await runSelection({ ...deps, site: SITE });
    await publishSteps();
    expect(ig.count("create")).toBe(1);
    expect(ig.count("publish")).toBe(1);
    expect(await testDb.prisma.publication.count()).toBe(1);
  });

  it("11. approval-required mode blocks unapproved videos", async () => {
    for (const a of ["HERO", "VILLAIN"]) {
      const { character } = await play(findSeed((c) => c.alignment === a));
      await reel(character.id);
    }
    expect(await runSelection({ ...deps, site: SITE })).toMatchObject({
      queued: 2,
      autoApproved: 0,
    });
    for (let i = 0; i < 48; i++) {
      await processNextPublication(deps);
      tick(60 * 60_000);
    }
    expect(ig.count("create")).toBe(0);
    expect(ig.count("publish")).toBe(0);
    expect(
      (await testDb.prisma.publication.findMany()).every((p) => p.status === "PENDING_REVIEW")
    ).toBe(true);
  });

  it("12. disabling automatic publishing prevents new automatic publication attempts", async () => {
    // Prerequisites for auto mode: verified credentials and one approved publication.
    const first = await play(findSeed((c) => c.alignment === "HERO"));
    await reel(first.character.id);
    await runSelection({ ...deps, site: SITE });
    await approvePublication(
      deps,
      adminId,
      (await testDb.prisma.publication.findFirstOrThrow()).id
    );
    await publishSteps();
    expect((await checkCredentials(deps, adminId)).outcome).toBe("ok");
    expect(
      (
        await updateSettings(deps, adminId, {
          mode: "AUTO_PUBLISH",
          confirm: AUTO_PUBLISH_CONFIRMATION,
        })
      ).outcome
    ).toBe("ok");

    const second = await play(findSeed((c) => c.alignment === "VILLAIN"));
    await reel(second.character.id);
    expect(await runSelection({ ...deps, site: SITE })).toMatchObject({ autoApproved: 1 });
    const creates = ig.count("create");

    // Switched off before the publisher picked it up: back to review, nothing sent.
    expect((await updateSettings(deps, adminId, { mode: "APPROVAL_REQUIRED" })).outcome).toBe("ok");
    const auto = await testDb.prisma.publication.findFirstOrThrow({
      where: { characterId: second.character.id },
    });
    expect(auto.status).toBe("PENDING_REVIEW");
    await publishSteps();
    expect(ig.count("create")).toBe(creates);
    const third = await play(findSeed((c) => c.alignment === "ANTIHERO"));
    await reel(third.character.id);
    expect(await runSelection({ ...deps, site: SITE })).toMatchObject({ autoApproved: 0 });
    expect(
      await testDb.prisma.auditEvent.count({ where: { action: "publication.returned_to_review" } })
    ).toBe(1);
  });

  it("13. private visitor data never appears in published videos", async () => {
    const visitor = {
      "x-real-ip": "203.0.113.77",
      "user-agent": "SecretBrowser/9.9 (visitor-fingerprint-XYZ)",
    };
    const { token, character } = await play(
      findSeed((c) => c.alignment === "HERO"),
      visitor
    );
    const session = await testDb.prisma.generationSession.findFirstOrThrow({
      where: { id: character.sessionId },
    });
    const { script, frames } = await reel(character.id);
    await runSelection({ ...deps, site: SITE });
    const publication = await testDb.prisma.publication.findFirstOrThrow();
    await approvePublication(deps, adminId, publication.id);
    await publishSteps();
    const published = JSON.stringify([
      script,
      frames,
      await testDb.prisma.publication.findFirstOrThrow(),
      ig.calls.filter((c) => c.op === "create").map((c) => c.payload),
    ]);
    const secrets = [
      visitor["x-real-ip"],
      "visitor-fingerprint-XYZ",
      "SecretBrowser",
      token,
      session.tokenHash,
      session.idempotencyKey!,
      session.id,
    ];
    for (const secret of secrets) expect(published, secret).not.toContain(secret);
    // The script carries only character facts and presentation.
    expect(Object.keys(script).sort()).toEqual(
      [
        "alignment",
        "antiheroPath",
        "characterId",
        "closing",
        "hook",
        "name",
        "pace",
        "path",
        "rarity",
        "reactionIds",
        "reveals",
        "rulesVersion",
        "schema",
        "score",
        "statTotal",
        "stats",
        "templateVersion",
        "traitBonus",
        "traits",
        "verdict",
      ].sort()
    );
  });

  it("14. unlicensed or unapproved media assets are rejected by the production asset checklist", async () => {
    expect((await checkAssets(process.cwd())).ok).toBe(true);
    const dir = await mkdtemp(join(tmpdir(), "sd-e2e-assets-"));
    try {
      await cp(join(process.cwd(), "remotion"), join(dir, "remotion"), { recursive: true });
      await mkdir(join(dir, "remotion/public/music"), { recursive: true });
      await writeFile(join(dir, "remotion/public/music/popular-song.mp3"), "ID3 not licensed");
      await writeFile(
        join(dir, "remotion/public/sfx/impact.wav"),
        "replaced with an unvetted file"
      );
      const result = await checkAssets(dir);
      expect(result.ok).toBe(false);
      expect(result.problems).toEqual(
        expect.arrayContaining([
          "remotion/public/music/popular-song.mp3: not in the asset checklist",
          "remotion/public/sfx/impact.wav: changed since it was approved",
        ])
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
