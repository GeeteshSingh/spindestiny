import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  AUTO_PUBLISH_CONFIRMATION,
  MAX_UPLOAD_ATTEMPTS,
  PROCESSING_TIMEOUT_MS,
} from "@/config/publishing";
import { createAdminApi } from "@/lib/admin/handlers";
import { ADMIN_COOKIE, upsertAdmin } from "@/lib/admin/service";
import { createApi, SESSION_COOKIE } from "@/lib/api/handlers";
import { runCronJob } from "@/lib/cron/handler";
import {
  InstagramError,
  type ContainerStatus,
  type ErrorKind,
  type InstagramClient,
  type InstagramConfig,
} from "@/lib/instagram/client";
import { rulesV2 } from "@/lib/generation/rules-v2";
import { MemoryRateLimitStore } from "@/lib/rate-limit/memory-store";
import {
  approvePublication,
  checkCredentials,
  processNextPublication,
  queueRender,
  runSelection,
  updateSettings,
  type PublishDeps,
} from "@/lib/publishing/service";
import { UNPUBLISHED_VIDEO_RETENTION_MS, cleanupRenders, requestRender } from "@/lib/reels/service";
import type { VideoStore } from "@/lib/reels/storage";
import { processNextRender } from "@/lib/reels/worker";
import { loadServerConfig } from "@/lib/server/config";
import { seededRandom } from "../helpers/random";
import { syntheticMp4 } from "../helpers/mp4";
import { characterRow } from "../helpers/reel-fixtures";
import { createTestDatabase } from "./helpers/database";

/** Phase 13: selection, review, the publishing state machine and the Instagram flow (mocked). */

const ORIGIN = "http://localhost:3000";
const config = loadServerConfig({ NODE_ENV: "test" });
const IG: InstagramConfig = {
  userId: "17841400000000001",
  accessToken: "IGAAtesttokentesttokentesttoken123",
  apiVersion: "v25.0",
  publishingEnabled: true,
};

/** Scripted stand-in for Meta's API. Records every call; never pretends beyond its script. */
class FakeInstagram implements InstagramClient {
  calls: string[] = [];
  statuses: ContainerStatus[] = [];
  failNext: Partial<
    Record<
      "create" | "status" | "publish" | "quota" | "verify",
      { kind: ErrorKind; subcode?: number }
    >
  > = {};
  quota = { used: 0, total: 100 };
  userId = IG.userId;
  private containers = 0;
  private fail(op: keyof FakeInstagram["failNext"]) {
    const f = this.failNext[op];
    if (f) {
      delete this.failNext[op];
      throw new InstagramError(f.kind, `fake ${f.kind}`, undefined, f.subcode);
    }
  }
  async verify() {
    this.calls.push("verify");
    this.fail("verify");
    return { userId: this.userId, username: "spindestiny" };
  }
  async publishingQuota() {
    this.calls.push("quota");
    this.fail("quota");
    return this.quota;
  }
  async createReelContainer(input: { videoUrl: string; caption: string }) {
    this.calls.push(`create:${input.videoUrl}`);
    this.fail("create");
    return `container-${++this.containers}`;
  }
  async containerStatus(id: string) {
    this.calls.push(`status:${id}`);
    this.fail("status");
    return this.statuses.shift() ?? "FINISHED";
  }
  async publish(id: string) {
    this.calls.push(`publish:${id}`);
    this.fail("publish");
    return `media-for-${id}`;
  }
  async permalink(mediaId: string) {
    this.calls.push(`permalink:${mediaId}`);
    return `https://www.instagram.com/reel/${mediaId}/`;
  }
  count(prefix: string) {
    return this.calls.filter((c) => c.startsWith(prefix)).length;
  }
}

/** A Blob-like store: public https URLs, nothing written anywhere. */
const blobStore: VideoStore = {
  kind: "blob",
  put: async (key) => ({
    storageKey: `https://store.public.blob.vercel-storage.com/${key}`,
    url: `https://store.public.blob.vercel-storage.com/${key}`,
    sizeBytes: 4096,
  }),
  delete: async () => {},
};

let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
let clock: { now: Date };
let ig: FakeInstagram;
let deps: PublishDeps;
let adminId: string;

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
  clock = { now: new Date("2026-10-16T09:00:00.000Z") };
  ig = new FakeInstagram();
  deps = { db: testDb.prisma, now: () => clock.now, instagram: ig, config: IG };
  adminId = (await upsertAdmin(testDb.prisma, "pub@example.test", "correct horse battery staple"))
    .id;
  // Tests choose their own candidates: accept every score.
  await updateSettings(deps, adminId, { minSelectionScore: 0, dailyLimit: 2 });
});

const seedFor = (alignment: string, skip = 0) => {
  let found = 0;
  for (let s = 1; ; s++)
    if (characterRow(rulesV2, s).alignment === alignment && found++ === skip) return s;
};

/** A completed character with a successfully rendered reel at a public URL. */
async function renderedReel(seed = seedFor("HERO")) {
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
  const cookie = `${SESSION_COOKIE}=${started.cookies.get(SESSION_COOKIE)!.value}`;
  const complete = await api.complete(
    new NextRequest(`${ORIGIN}/api/sessions/current/complete`, {
      method: "POST",
      headers: { origin: ORIGIN, cookie },
    })
  );
  let body = await complete.json();
  if (!body.session.character) {
    body = await (
      await api.antiheroPath(
        new NextRequest(`${ORIGIN}/api/sessions/current/antihero-path`, {
          method: "POST",
          headers: { origin: ORIGIN, cookie, "content-type": "application/json" },
          body: JSON.stringify({ path: "destroy" }),
        })
      )
    ).json();
  }
  const characterId: string = body.session.character.id;
  await requestRender(
    { db: testDb.prisma, now: () => clock.now, site: "spindestiny.example" },
    { characterId }
  );
  const step = await processNextRender({
    db: testDb.prisma,
    now: () => clock.now,
    store: blobStore,
    renderer: {
      render: async (_s, out) => (await writeFile(out, syntheticMp4()), { durationMs: 41_800 }),
    },
  });
  if (step.outcome !== "succeeded") throw new Error(`render ${step.outcome}`);
  return { characterId, renderId: step.renderId };
}
const tick = (ms: number) => (clock.now = new Date(clock.now.getTime() + ms));
const pub = () => testDb.prisma.publication.findFirstOrThrow();
const audits = async (prefix: string) =>
  (
    await testDb.prisma.auditEvent.findMany({
      where: { action: { startsWith: prefix } },
      orderBy: { createdAt: "asc" },
    })
  ).map((a) => a.action);

/** Approves the first queued publication and runs the publisher until it settles. */
async function approveAndPublish() {
  await runSelection({ ...deps, site: "spindestiny.example" });
  const p = await pub();
  expect((await approvePublication(deps, adminId, p.id)).outcome).toBe("ok");
  const steps = [];
  for (let i = 0; i < 6; i++) {
    const s = await processNextPublication(deps);
    steps.push(s);
    if (s.outcome === "idle") tick(61_000);
  }
  return steps;
}

// ---------------------------------------------------------------------------

describe("approval-required flow (default)", () => {
  it("defaults to APPROVAL_REQUIRED, 1 per day, no auto-render", async () => {
    await testDb.prisma.publishingSettings.deleteMany();
    const settings = await testDb.prisma.publishingSettings.upsert({
      where: { id: 1 },
      create: { id: 1 },
      update: {},
    });
    expect(settings).toMatchObject({
      mode: "APPROVAL_REQUIRED",
      dailyLimit: 1,
      autoRenderPerDay: 0,
      pausedAt: null,
    });
  });

  it("queues, waits for approval, then uploads, waits for processing and publishes once", async () => {
    const { characterId } = await renderedReel();
    const selection = await runSelection({ ...deps, site: "spindestiny.example" });
    expect(selection).toMatchObject({ queued: 1, autoApproved: 0 });
    let p = await pub();
    expect(p).toMatchObject({ status: "PENDING_REVIEW", characterId });
    expect(p.caption).toContain("spindestiny.example");
    expect(p.selectionReasons.length).toBeGreaterThan(0);

    // Nothing is sent to Instagram before approval.
    expect(await processNextPublication(deps)).toEqual({ outcome: "idle", reason: "nothing_due" });
    expect(ig.calls).toEqual([]);

    await approvePublication(deps, adminId, p.id);
    ig.statuses = ["IN_PROGRESS", "IN_PROGRESS", "FINISHED"];
    expect(await processNextPublication(deps)).toMatchObject({
      outcome: "advanced",
      status: "PROCESSING",
    });
    p = await pub();
    expect(p).toMatchObject({ status: "PROCESSING", containerId: "container-1", attempts: 1 });
    expect(ig.count("create:https://store.public.blob.vercel-storage.com/")).toBe(1);

    // Polled at most once a minute; never published while processing.
    expect(await processNextPublication(deps)).toEqual({ outcome: "idle", reason: "nothing_due" });
    for (let i = 0; i < 2; i++) {
      tick(61_000);
      expect(await processNextPublication(deps)).toMatchObject({
        outcome: "deferred",
        reason: "processing",
      });
    }
    expect(ig.count("publish")).toBe(0);
    tick(61_000);
    expect(await processNextPublication(deps)).toMatchObject({ status: "PUBLISHED" });
    p = await pub();
    expect(p).toMatchObject({
      status: "PUBLISHED",
      mediaId: "media-for-container-1",
      permalink: "https://www.instagram.com/reel/media-for-container-1/",
    });
    expect(p.publishedAt).toEqual(clock.now);
    expect(ig.count("publish:")).toBe(1);
    expect(await audits("publication.")).toEqual([
      "publication.queued",
      "publication.approve",
      "publication.published",
    ]);
    // Done: nothing more happens.
    tick(3_600_000);
    expect(await processNextPublication(deps)).toEqual({ outcome: "idle", reason: "nothing_due" });
  });

  it("an admin can reject; rejected reels are never proposed again", async () => {
    await renderedReel();
    await runSelection({ ...deps, site: "" });
    const p = await pub();
    const { rejectPublication } = await import("@/lib/publishing/service");
    expect((await rejectPublication(deps, adminId, p.id)).outcome).toBe("ok");
    expect(await runSelection({ ...deps, site: "" })).toMatchObject({ queued: 0 });
    expect(await approvePublication(deps, adminId, p.id)).toEqual({
      outcome: "refused",
      reason: "wrong_state",
    });
  });
});

describe("acceptance criteria", () => {
  it("a render failure never triggers a publishing request", async () => {
    const seed = seedFor("VILLAIN");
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
    const cookie = `${SESSION_COOKIE}=${started.cookies.get(SESSION_COOKIE)!.value}`;
    await api.complete(
      new NextRequest(`${ORIGIN}/api/sessions/current/complete`, {
        method: "POST",
        headers: { origin: ORIGIN, cookie },
      })
    );
    const character = await testDb.prisma.character.findFirstOrThrow();
    const req = await requestRender(
      { db: testDb.prisma, now: () => clock.now, site: "" },
      { characterId: character.id }
    );
    if (!("render" in req)) throw new Error("not queued");
    const failing = {
      render: async () => {
        throw new Error("renderer down");
      },
    };
    for (let i = 0; i < 3; i++) {
      await processNextRender({
        db: testDb.prisma,
        now: () => clock.now,
        store: blobStore,
        renderer: failing,
      });
      tick(60 * 60_000);
    }
    expect((await testDb.prisma.reelRender.findFirstOrThrow()).status).toBe("FAILED");
    expect(await runSelection({ ...deps, site: "" })).toMatchObject({ queued: 0 });
    expect(await queueRender(deps, adminId, req.render.id)).toEqual({
      outcome: "refused",
      reason: "not_publishable",
    });
    expect(await processNextPublication(deps)).toEqual({ outcome: "idle", reason: "nothing_due" });
    expect(ig.calls).toEqual([]);
  });

  it("duplicate jobs never produce a duplicate publication", async () => {
    const { characterId, renderId } = await renderedReel();
    await Promise.all([1, 2, 3].map(() => runSelection({ ...deps, site: "" })));
    expect(await testDb.prisma.publication.count()).toBe(1);
    expect(await queueRender(deps, adminId, renderId)).toEqual({
      outcome: "refused",
      reason: "duplicate",
    });
    const p = await pub();
    await approvePublication(deps, adminId, p.id);
    // Five workers at once: one container, one publish.
    await Promise.all([1, 2, 3, 4, 5].map(() => processNextPublication(deps)));
    tick(61_000);
    await Promise.all([1, 2, 3, 4, 5].map(() => processNextPublication(deps)));
    expect(ig.count("create:")).toBe(1);
    expect(ig.count("publish:")).toBe(1);
    expect((await pub()).status).toBe("PUBLISHED");

    // A second video of the same character (new template version) can't be published too.
    const second = await testDb.prisma.reelRender.create({
      data: {
        characterId,
        templateVersion: 2,
        status: "SUCCEEDED",
        script: (await testDb.prisma.reelRender.findFirstOrThrow()).script as object,
        storageKey: "k",
        videoUrl: "https://store.public.blob.vercel-storage.com/x.mp4",
        sizeBytes: 1,
        durationMs: 40_000,
        renderedAt: clock.now,
        eligible: true,
      },
    });
    expect(await queueRender(deps, adminId, second.id)).toEqual({
      outcome: "refused",
      reason: "duplicate",
    });
    // Even a direct insert is stopped by the partial unique index.
    await expect(
      testDb.prisma.publication.create({
        data: {
          renderId: second.id,
          characterId,
          status: "APPROVED",
          selectionScore: 1,
          caption: "x",
        },
      })
    ).rejects.toThrow();
  });

  it("invalid credentials fail safely: publishing pauses and nothing is published", async () => {
    await renderedReel();
    await runSelection({ ...deps, site: "" });
    const p = await pub();
    await approvePublication(deps, adminId, p.id);
    ig.failNext.create = { kind: "auth" };
    expect(await processNextPublication(deps)).toMatchObject({ outcome: "paused", reason: "auth" });
    const after = await pub();
    expect(after.status).toBe("UPLOAD_PENDING");
    expect(after.lastError).toMatch(/auth/);
    const settings = await testDb.prisma.publishingSettings.findFirstOrThrow();
    expect(settings.pausedReason).toMatch(/^instagram_auth/);
    tick(3_600_000);
    expect(await processNextPublication(deps)).toEqual({ outcome: "idle", reason: "paused" });
    expect(ig.count("publish")).toBe(0);
    expect(await audits("publishing.")).toContain("publishing.pause");

    // Credential checks record failure and mismatch; verification is cleared.
    ig.failNext.verify = { kind: "auth" };
    expect(await checkCredentials(deps, adminId)).toEqual({ outcome: "error", kind: "auth" });
    ig.userId = "17841499999999999";
    expect(await checkCredentials(deps, adminId)).toEqual({ outcome: "mismatch" });
    expect(
      (await testDb.prisma.publishingSettings.findFirstOrThrow()).credentialsVerifiedAt
    ).toBeNull();
    expect(await checkCredentials({ ...deps, instagram: null, config: null }, adminId)).toEqual({
      outcome: "not_configured",
    });
  });

  it("processing delays are handled without premature publishing; timeouts retry, then fail", async () => {
    await renderedReel();
    await runSelection({ ...deps, site: "" });
    await approvePublication(deps, adminId, (await pub()).id);
    ig.statuses = Array(100).fill("IN_PROGRESS");
    let containers = 0;
    for (let i = 0; i < 60; i++) {
      await processNextPublication(deps);
      tick(61_000);
      containers = ig.count("create:");
      if ((await pub()).status === "FAILED") break;
    }
    const p = await pub();
    expect(p.status).toBe("FAILED");
    expect(p.lastError).toBe("processing_timeout");
    expect(containers).toBe(MAX_UPLOAD_ATTEMPTS);
    expect(ig.count("publish")).toBe(0);
    expect(PROCESSING_TIMEOUT_MS).toBeGreaterThanOrEqual(5 * 60_000);
    // An admin can retry a failed publication.
    const { retryPublication } = await import("@/lib/publishing/service");
    expect((await retryPublication(deps, adminId, p.id)).outcome).toBe("ok");
    expect(await pub()).toMatchObject({ status: "APPROVED", attempts: 0, containerId: null });
  });

  it("publication status is recorded accurately, including a lost publish response", async () => {
    await renderedReel();
    await runSelection({ ...deps, site: "" });
    await approvePublication(deps, adminId, (await pub()).id);
    await processNextPublication(deps); // container-1
    tick(61_000);
    ig.statuses = ["FINISHED", "PUBLISHED"];
    ig.failNext.publish = { kind: "transient" }; // the post went live, the response was lost
    expect(await processNextPublication(deps)).toMatchObject({
      outcome: "deferred",
      reason: "transient",
    });
    expect((await pub()).status).toBe("PROCESSING"); // not claimed as published
    tick(61_000);
    expect(await processNextPublication(deps)).toMatchObject({ status: "PUBLISHED" });
    const p = await pub();
    expect(p).toMatchObject({ status: "PUBLISHED", mediaId: null });
    expect(p.lastError).toMatch(/confirmed by container status/);
    expect(ig.count("publish:")).toBe(1); // never published twice
  });

  it("a container error or expiry makes a new container; a media error fails; rate limits wait", async () => {
    await renderedReel();
    await runSelection({ ...deps, site: "" });
    await approvePublication(deps, adminId, (await pub()).id);
    ig.failNext.quota = { kind: "rate_limit" };
    expect(await processNextPublication(deps)).toMatchObject({
      outcome: "deferred",
      reason: "rate_limited",
    });
    expect((await pub()).nextAttemptAt!.getTime()).toBeGreaterThan(
      clock.now.getTime() + 30 * 60_000
    );
    tick(2 * 3_600_000);
    await processNextPublication(deps); // container-1
    tick(61_000);
    ig.statuses = ["ERROR"];
    await processNextPublication(deps);
    expect(await pub()).toMatchObject({ status: "UPLOAD_PENDING", lastError: "container_error" });
    await processNextPublication(deps); // container-2
    expect(await pub()).toMatchObject({
      status: "PROCESSING",
      containerId: "container-2",
      attempts: 2,
    });
    tick(61_000);
    ig.statuses = ["FINISHED"];
    ig.failNext.publish = { kind: "media" };
    await processNextPublication(deps);
    expect((await pub()).status).toBe("FAILED");
    expect(ig.count("permalink")).toBe(0);
  });

  it("auto-publishing cannot be enabled accidentally, and switches off instantly", async () => {
    const refuse = async (d: PublishDeps, confirm?: string) =>
      updateSettings(d, adminId, { mode: "AUTO_PUBLISH", confirm });
    expect(await refuse(deps)).toEqual({ outcome: "refused", reason: "confirmation_required" });
    expect(await refuse(deps, "yes")).toEqual({
      outcome: "refused",
      reason: "confirmation_required",
    });
    expect(
      await refuse(
        { ...deps, config: { ...IG, publishingEnabled: false } },
        AUTO_PUBLISH_CONFIRMATION
      )
    ).toEqual({ outcome: "refused", reason: "publishing_disabled" });
    expect(await refuse(deps, AUTO_PUBLISH_CONFIRMATION)).toEqual({
      outcome: "refused",
      reason: "credentials_unverified",
    });
    expect((await checkCredentials(deps, adminId)).outcome).toBe("ok");
    expect(await refuse(deps, AUTO_PUBLISH_CONFIRMATION)).toEqual({
      outcome: "refused",
      reason: "no_verified_publication",
    });
    // One reel published with approval proves the integration end to end.
    await renderedReel();
    await approveAndPublish();
    expect((await pub()).status).toBe("PUBLISHED");
    const enabled = await refuse(deps, AUTO_PUBLISH_CONFIRMATION);
    expect(enabled.outcome).toBe("ok");
    expect(await audits("publishing.settings")).toHaveLength(2); // the beforeEach change + this one

    // In auto mode the best reels are approved without review…
    await renderedReel(seedFor("VILLAIN"));
    expect(await runSelection({ ...deps, site: "" })).toMatchObject({ autoApproved: 1 });
    // …and switching to MANUAL stops publishing at the next step, no confirmation needed.
    expect((await updateSettings(deps, adminId, { mode: "MANUAL" })).outcome).toBe("ok");
    expect(await processNextPublication(deps)).toEqual({ outcome: "idle", reason: "manual_mode" });
  });

  it("manual mode works without any Instagram integration", async () => {
    const offline = { ...deps, instagram: null, config: null };
    await updateSettings(offline, adminId, { mode: "MANUAL" });
    const { renderId } = await renderedReel();
    expect(await runSelection({ ...offline, site: "" })).toMatchObject({ queued: 0 });
    expect(await queueRender(offline, adminId, renderId)).toEqual({
      outcome: "refused",
      reason: "manual_mode",
    });
    expect(await processNextPublication(offline)).toEqual({
      outcome: "idle",
      reason: "manual_mode",
    });
    // The video stays available to admins (download).
    expect((await testDb.prisma.reelRender.findFirstOrThrow()).videoUrl).toMatch(/^https:/);
    // Approval mode without credentials: review works, nothing is sent.
    await updateSettings(offline, adminId, { mode: "APPROVAL_REQUIRED" });
    expect(await runSelection({ ...offline, site: "" })).toMatchObject({ queued: 1 });
    await approvePublication(offline, adminId, (await pub()).id);
    expect(await processNextPublication(offline)).toEqual({
      outcome: "idle",
      reason: "not_configured",
    });
    expect(
      await processNextPublication({ ...deps, config: { ...IG, publishingEnabled: false } })
    ).toEqual({ outcome: "idle", reason: "publishing_disabled" });
  });
});

describe("policy", () => {
  it("respects the daily limit across a rolling 24 hours", async () => {
    await updateSettings(deps, adminId, { dailyLimit: 1 });
    await renderedReel(seedFor("HERO"));
    await renderedReel(seedFor("VILLAIN"));
    await runSelection({ ...deps, site: "" });
    const all = await testDb.prisma.publication.findMany({ orderBy: { createdAt: "asc" } });
    expect(all).toHaveLength(2);
    for (const p of all) await approvePublication(deps, adminId, p.id);
    for (let i = 0; i < 6; i++) {
      await processNextPublication(deps);
      tick(61_000);
    }
    const statuses = (await testDb.prisma.publication.findMany()).map((p) => p.status).sort();
    expect(statuses).toEqual(["APPROVED", "PUBLISHED"]);
    expect(ig.count("publish:")).toBe(1);
    tick(24 * 3_600_000);
    for (let i = 0; i < 4; i++) {
      await processNextPublication(deps);
      tick(61_000);
    }
    expect(
      (await testDb.prisma.publication.findMany()).every((p) => p.status === "PUBLISHED")
    ).toBe(true);
  });

  it("only queues reels at or above the threshold, within a bounded queue", async () => {
    await updateSettings(deps, adminId, { minSelectionScore: 100, dailyLimit: 1 });
    await renderedReel();
    expect(await runSelection({ ...deps, site: "" })).toMatchObject({ queued: 0 });
    await updateSettings(deps, adminId, { minSelectionScore: 0 });
    for (const s of [seedFor("VILLAIN"), seedFor("HERO", 1), seedFor("VILLAIN", 1)])
      await renderedReel(s);
    expect(await runSelection({ ...deps, site: "" })).toMatchObject({ queued: 3 }); // 1 × 3
    expect(await runSelection({ ...deps, site: "" })).toMatchObject({ queued: 0 });
  });

  it("auto-render requests renders for the best new characters only when enabled", async () => {
    await renderedReel(); // one already rendered
    const api = createApi({
      db: testDb.prisma,
      config,
      rateLimitStore: new MemoryRateLimitStore(),
      now: () => clock.now,
      rng: seededRandom(seedFor("VILLAIN")),
      rules: rulesV2,
    });
    const started = await api.startSession(
      new NextRequest(`${ORIGIN}/api/sessions`, {
        method: "POST",
        body: JSON.stringify({ playerName: "Test Player" }),
        headers: { origin: ORIGIN, "idempotency-key": randomUUID() },
      })
    );
    await api.complete(
      new NextRequest(`${ORIGIN}/api/sessions/current/complete`, {
        method: "POST",
        headers: {
          origin: ORIGIN,
          cookie: `${SESSION_COOKIE}=${started.cookies.get(SESSION_COOKIE)!.value}`,
        },
      })
    );
    expect(await runSelection({ ...deps, site: "" })).toMatchObject({ rendersRequested: 0 });
    await updateSettings(deps, adminId, { autoRenderPerDay: 5 });
    expect(await runSelection({ ...deps, site: "" })).toMatchObject({ rendersRequested: 1 });
    expect(await runSelection({ ...deps, site: "" })).toMatchObject({ rendersRequested: 0 });
  });

  it("hiding a character cancels its queued publication; an in-flight one is cancelled before publishing", async () => {
    const { characterId } = await renderedReel();
    await runSelection({ ...deps, site: "" });
    await approvePublication(deps, adminId, (await pub()).id);
    await processNextPublication(deps); // uploading: container created
    await testDb.prisma.character.update({
      where: { id: characterId },
      data: { hiddenAt: clock.now },
    });
    await testDb.prisma.reelRender.updateMany({ data: { eligible: false } });
    tick(61_000);
    expect(await processNextPublication(deps)).toMatchObject({ status: "CANCELLED" });
    expect(ig.count("publish")).toBe(0);
  });

  it("retention keeps videos that are under review or being published", async () => {
    await renderedReel();
    await runSelection({ ...deps, site: "" });
    tick(UNPUBLISHED_VIDEO_RETENTION_MS + 1);
    expect(
      await cleanupRenders({ db: testDb.prisma, now: () => clock.now, store: blobStore })
    ).toMatchObject({ expired: 0 });
    expect((await testDb.prisma.reelRender.findFirstOrThrow()).status).toBe("SUCCEEDED");
  });
});

describe("admin API and cron", () => {
  it("publishing endpoints require a same-origin admin; refusals explain themselves", async () => {
    const admin = createAdminApi(
      {
        db: testDb.prisma,
        config,
        rateLimitStore: new MemoryRateLimitStore(),
        now: () => clock.now,
      },
      { instagram: ig, config: IG }
    );
    const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
      new NextRequest(`${ORIGIN}${path}`, {
        method: "POST",
        headers: { origin: ORIGIN, "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
      });
    expect(
      (await admin.publishingSettings(post("/api/admin/publishing/settings", { mode: "MANUAL" })))
        .status
    ).toBe(401);
    const login = await admin.login(
      post("/api/admin/session", {
        email: "pub@example.test",
        password: "correct horse battery staple",
      })
    );
    const cookie = `${ADMIN_COOKIE}=${login.cookies.get(ADMIN_COOKIE)!.value}`;
    expect(
      (
        await admin.publishingSettings(
          post(
            "/api/admin/publishing/settings",
            { mode: "MANUAL" },
            { cookie, origin: "https://evil.example" }
          )
        )
      ).status
    ).toBe(403);
    expect(
      (
        await admin.publishingSettings(
          post("/api/admin/publishing/settings", { dailyLimit: 500 }, { cookie })
        )
      ).status
    ).toBe(400);
    const auto = await admin.publishingSettings(
      post("/api/admin/publishing/settings", { mode: "AUTO_PUBLISH" }, { cookie })
    );
    expect(auto.status).toBe(409);
    expect((await auto.json()).error.code).toBe("confirmation_required");
    const check = await admin.publishingAction(
      post("/api/admin/publishing/check-credentials", {}, { cookie }),
      "check-credentials"
    );
    expect(await check.json()).toMatchObject({
      ok: true,
      username: "spindestiny",
      quota: { used: 0, total: 100 },
    });
    const missing = await admin.publicationAction(
      post(`/api/admin/publications/${randomUUID()}/approve`, {}, { cookie }),
      randomUUID(),
      "approve"
    );
    expect(missing.status).toBe(404);
    expect(
      (await admin.publishingAction(post("/api/admin/publishing/pause", {}, { cookie }), "pause"))
        .status
    ).toBe(200);
    expect(await processNextPublication(deps)).toEqual({ outcome: "idle", reason: "paused" });
    expect(
      (await admin.publishingAction(post("/api/admin/publishing/resume", {}, { cookie }), "resume"))
        .status
    ).toBe(200);
  });

  it("cron jobs refuse requests without the secret", async () => {
    let ran = false;
    const job = async () => ((ran = true), {});
    const bad = await runCronJob(
      new NextRequest(`${ORIGIN}/api/cron/reels`),
      "s".repeat(40),
      "test",
      job
    );
    expect(bad.status).toBe(401);
    expect(ran).toBe(false);
    const ok = await runCronJob(
      new NextRequest(`${ORIGIN}/api/cron/reels`, {
        headers: { authorization: `Bearer ${"s".repeat(40)}` },
      }),
      "s".repeat(40),
      "test",
      job
    );
    expect(ok.status).toBe(200);
    expect(ran).toBe(true);
  });
});
