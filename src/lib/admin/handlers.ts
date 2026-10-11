import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { clientIp, isCrossSiteRequest } from "@/lib/http/request";
import { MemoryRateLimitStore } from "@/lib/rate-limit/memory-store";
import { UpstashRateLimitStore } from "@/lib/rate-limit/upstash-store";
import { loadServerConfig } from "@/lib/server/config";
import {
  ADMIN_COOKIE,
  createReport,
  currentAdmin,
  dismissReport,
  login,
  logout,
  setCharacterHidden,
  type AdminDeps,
  type AdminIdentity,
} from "./service";
import { logFailure } from "@/lib/server/log";
import { cancelRender, requestRender, retryRender, type ReelDeps } from "@/lib/reels/service";
import { LocalVideoStore, reelStorageConfig } from "@/lib/reels/storage";
import { thresholdsSchema } from "@/lib/reels/thresholds";
import {
  GraphInstagramClient,
  loadInstagramConfig,
  type InstagramClient,
  type InstagramConfig,
} from "@/lib/instagram/client";
import {
  approvePublication,
  cancelPublication,
  checkCredentials,
  pausePublishing,
  queueRender,
  rejectPublication,
  resumePublishing,
  retryPublication,
  updateSettings,
  type PublishDeps,
} from "@/lib/publishing/service";

/** HTTP layer for admin and moderation endpoints (Phase 6, ADR-027). */

const NO_STORE = { "Cache-Control": "no-store" };

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { ...NO_STORE, ...headers } });
}
const fail = (code: string, message: string, status: number, headers?: Record<string, string>) =>
  json({ error: { code, message } }, status, headers);

class BadRequest extends Error {}

async function readJsonBody(request: NextRequest): Promise<unknown> {
  // Mutations accept JSON only: a cross-site HTML form can't send it without CORS.
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json"))
    throw new UnsupportedMedia();
  try {
    return JSON.parse((await request.text()) || "{}");
  } catch {
    throw new BadRequest("Request body must be JSON.");
  }
}
class UnsupportedMedia extends Error {}

function withErrors(name: string, handler: () => Promise<NextResponse>): Promise<NextResponse> {
  return handler().catch((error: unknown) => {
    if (error instanceof BadRequest) return fail("invalid_request", error.message, 400);
    if (error instanceof UnsupportedMedia)
      return fail("unsupported_media_type", "Send JSON (Content-Type: application/json).", 415);
    logFailure("admin_api_error", { route: name }, error);
    return fail("internal", "Something went wrong. Try again.", 500);
  });
}

const loginBody = z.strictObject({
  email: z.string().trim().min(3).max(254),
  password: z.string().min(1).max(200),
});
const visibilityBody = z.strictObject({
  hidden: z.boolean(),
  note: z.string().trim().max(200).optional(),
});
const reportBody = z.strictObject({ reason: z.enum(["OFFENSIVE", "SPAM", "OTHER"]) });
const reelBody = z.strictObject({
  characterId: z.string().max(20),
  pace: z.enum(["standard", "quick"]).optional(),
});

/** Host for the reel's closing card, from NEXT_PUBLIC_SITE_URL (empty if unset). */
export function siteHost(url = process.env.NEXT_PUBLIC_SITE_URL): string {
  try {
    return url ? new URL(url).host : "";
  } catch {
    return "";
  }
}

const settingsBody = z.strictObject({
  mode: z.enum(["MANUAL", "APPROVAL_REQUIRED", "AUTO_PUBLISH"]).optional(),
  dailyLimit: z.number().int().min(0).max(25).optional(),
  minSelectionScore: z.number().int().min(0).max(100).optional(),
  autoRenderPerDay: z.number().int().min(0).max(20).optional(),
  reactionThresholds: thresholdsSchema.nullable().optional(),
  confirm: z.string().max(100).optional(),
});
const queueBody = z.strictObject({ renderId: z.uuid() });

const SETTINGS_REFUSED: Record<string, string> = {
  confirmation_required: "Type the confirmation phrase to switch on automatic publishing.",
  publishing_disabled:
    "Publishing is disabled in this environment (INSTAGRAM_PUBLISHING_ENABLED is not true).",
  credentials_unverified: "Check the Instagram credentials first.",
  no_verified_publication:
    "Publish at least one reel with approval first, to confirm the integration works end to end.",
  paused: "Publishing is paused. Resolve the cause and resume it first.",
  invalid_thresholds: "Those reaction thresholds aren't valid.",
};
const REVIEW_REFUSED: Record<string, string> = {
  manual_mode: "Publishing mode is Manual: videos are for download only.",
  wrong_state: "That action isn't possible in the publication's current state.",
  duplicate: "This character already has a reel in the queue or published.",
  not_publishable:
    "This video can't be published: the character is hidden, it isn't rendered, or it's stored on local disk (publishing needs Blob storage).",
  busy: "The publisher is working on this publication right now. Try again in a minute.",
};

/** Instagram client from the environment, or nulls when not configured. */
export function publishingFromEnv(): Pick<PublishDeps, "instagram" | "config"> {
  const config = loadInstagramConfig();
  return { config, instagram: config ? new GraphInstagramClient(config) : null };
}

const REEL_NOT_ELIGIBLE: Record<string, string> = {
  not_completed: "This character isn't completed.",
  hidden: "Hidden characters can't get a reel.",
  no_event_log:
    "This character was created before spin events were recorded, so there is no authoritative event log to build a reel from.",
};

export function createAdminApi(
  deps: AdminDeps,
  publishing: {
    instagram: InstagramClient | null;
    config: InstagramConfig | null;
  } = publishingFromEnv()
) {
  const token = (request: NextRequest) => request.cookies.get(ADMIN_COOKIE)?.value;
  const publishDeps: PublishDeps = { db: deps.db, now: deps.now, ...publishing };

  /** Mutation guard: same origin, JSON, signed-in admin. */
  async function guard(
    request: NextRequest
  ): Promise<{ admin: AdminIdentity; body: unknown } | NextResponse> {
    if (isCrossSiteRequest(request))
      return fail("forbidden", "Cross-site requests are not allowed.", 403);
    const admin = await currentAdmin(deps, token(request));
    if (!admin) return fail("unauthorized", "Sign in as an administrator.", 401);
    return { admin, body: await readJsonBody(request) };
  }

  return {
    /** POST /api/admin/session { email, password } */
    login: (request: NextRequest) =>
      withErrors("POST /api/admin/session", async () => {
        if (isCrossSiteRequest(request))
          return fail("forbidden", "Cross-site requests are not allowed.", 403);
        const body = loginBody.safeParse(await readJsonBody(request));
        if (!body.success) throw new BadRequest("Body must be {email, password}.");
        const result = await login(deps, { ...body.data, ip: clientIp(request) });
        if (result.outcome === "rate_limited")
          return fail("rate_limited", "Too many sign-in attempts. Try again later.", 429, {
            "Retry-After": String(result.retryAfterSeconds),
          });
        if (result.outcome !== "ok")
          // Same message for unknown email, wrong password and lockout (no enumeration).
          return fail(
            "invalid_credentials",
            "Email or password is incorrect, or the account is temporarily locked.",
            401
          );
        const response = json({ admin: { email: result.admin.email } });
        response.cookies.set(ADMIN_COOKIE, result.token, {
          httpOnly: true,
          secure: deps.config.secureCookies,
          sameSite: "strict",
          path: "/",
          expires: result.expiresAt,
        });
        return response;
      }),

    /** DELETE /api/admin/session */
    logout: (request: NextRequest) =>
      withErrors("DELETE /api/admin/session", async () => {
        if (isCrossSiteRequest(request))
          return fail("forbidden", "Cross-site requests are not allowed.", 403);
        await logout(deps, token(request));
        const response = json({ ok: true });
        response.cookies.set(ADMIN_COOKIE, "", { path: "/", maxAge: 0 });
        return response;
      }),

    /** POST /api/admin/characters/{id}/visibility { hidden, note? } */
    setVisibility: (request: NextRequest, id: string) =>
      withErrors("POST /api/admin/characters/[id]/visibility", async () => {
        const g = await guard(request);
        if (g instanceof NextResponse) return g;
        const body = visibilityBody.safeParse(g.body);
        if (!body.success) throw new BadRequest("Body must be {hidden: boolean, note?: string}.");
        const result = await setCharacterHidden(
          deps,
          g.admin,
          id,
          body.data.hidden,
          body.data.note
        );
        if (result.outcome === "not_found") return fail("not_found", "Character not found.", 404);
        return json({ ok: true });
      }),

    /** POST /api/admin/reports/{id}/dismiss {} */
    dismissReport: (request: NextRequest, id: string) =>
      withErrors("POST /api/admin/reports/[id]/dismiss", async () => {
        const g = await guard(request);
        if (g instanceof NextResponse) return g;
        if (!z.uuid().safeParse(id).success) return fail("not_found", "Report not found.", 404);
        const result = await dismissReport(deps, g.admin, id);
        if (result.outcome === "not_found") return fail("not_found", "Report not found.", 404);
        return json({ ok: true });
      }),

    /** POST /api/admin/reels { characterId, pace? } — queue a reel render (idempotent). */
    requestReel: (request: NextRequest) =>
      withErrors("POST /api/admin/reels", async () => {
        const g = await guard(request);
        if (g instanceof NextResponse) return g;
        const body = reelBody.safeParse(g.body);
        if (!body.success) throw new BadRequest('Body must be {"characterId": string, "pace"?}.');
        const reelDeps: ReelDeps = { db: deps.db, now: deps.now, site: siteHost() };
        const result = await requestRender(reelDeps, { ...body.data, adminId: g.admin.id });
        if (result.outcome === "not_found") return fail("not_found", "Character not found.", 404);
        if (result.outcome === "not_eligible")
          return fail(
            "not_eligible",
            REEL_NOT_ELIGIBLE[result.reason] ??
              `The event log can't be verified (${result.reason}), so no reel is made.`,
            409
          );
        return json(
          {
            outcome: result.outcome,
            render: { id: result.render.id, status: result.render.status },
          },
          result.outcome === "exists" ? 200 : 202
        );
      }),

    /** POST /api/admin/reels/{id}/retry {} and /cancel {} */
    reelAction: (request: NextRequest, id: string, action: "retry" | "cancel") =>
      withErrors(`POST /api/admin/reels/[id]/${action}`, async () => {
        const g = await guard(request);
        if (g instanceof NextResponse) return g;
        if (!z.uuid().safeParse(id).success) return fail("not_found", "Render not found.", 404);
        const run = action === "retry" ? retryRender : cancelRender;
        const result = await run(deps, g.admin.id, id);
        if (result.outcome === "not_found") return fail("not_found", "Render not found.", 404);
        if (result.outcome === "conflict")
          return fail(
            "conflict",
            `A ${result.status.toLowerCase()} render can't be ${action === "retry" ? "retried" : "cancelled"}.`,
            409
          );
        return json({ render: { id: result.render.id, status: result.render.status } });
      }),

    /** GET /api/admin/reels/{id}/video — admin-only preview (local store) or redirect (Blob). */
    reelVideo: (request: NextRequest, id: string) =>
      withErrors("GET /api/admin/reels/[id]/video", async () => {
        const admin = await currentAdmin(deps, token(request));
        if (!admin) return fail("unauthorized", "Sign in as an administrator.", 401);
        if (!z.uuid().safeParse(id).success) return fail("not_found", "Video not found.", 404);
        const render = await deps.db.reelRender.findUnique({
          where: { id },
          select: { status: true, storageKey: true, videoUrl: true },
        });
        if (render?.status !== "SUCCEEDED" || !render.storageKey)
          return fail("not_found", "Video not found.", 404);
        const download = request.nextUrl.searchParams.get("download") === "1";
        if (render.videoUrl?.startsWith("https://")) {
          // Vercel Blob serves `?download=1` with Content-Disposition: attachment.
          const target = new URL(render.videoUrl);
          if (download) target.searchParams.set("download", "1");
          return NextResponse.redirect(target, { status: 302, headers: NO_STORE });
        }
        const config = reelStorageConfig();
        if (config.kind !== "local") return fail("not_found", "Video not found.", 404);
        return localVideoResponse(
          new LocalVideoStore(config.dir),
          render.storageKey,
          request,
          download ? `spindestiny-reel-${id.slice(0, 8)}.mp4` : null
        );
      }),

    /** POST /api/admin/publishing/settings { mode?, dailyLimit?, minSelectionScore?, autoRenderPerDay?, confirm? } */
    publishingSettings: (request: NextRequest) =>
      withErrors("POST /api/admin/publishing/settings", async () => {
        const g = await guard(request);
        if (g instanceof NextResponse) return g;
        const body = settingsBody.safeParse(g.body);
        if (!body.success)
          throw new BadRequest(body.error.issues[0]?.message ?? "Invalid settings.");
        const result = await updateSettings(publishDeps, g.admin.id, body.data);
        if (result.outcome === "refused")
          return fail(result.reason, SETTINGS_REFUSED[result.reason]!, 409);
        const { mode, dailyLimit, minSelectionScore, autoRenderPerDay } = result.settings;
        return json({ settings: { mode, dailyLimit, minSelectionScore, autoRenderPerDay } });
      }),

    /** POST /api/admin/publishing/{check-credentials|pause|resume} {} */
    publishingAction: (request: NextRequest, action: "check-credentials" | "pause" | "resume") =>
      withErrors(`POST /api/admin/publishing/${action}`, async () => {
        const g = await guard(request);
        if (g instanceof NextResponse) return g;
        if (action === "pause") {
          await pausePublishing(deps.db, g.admin.id, "paused_by_admin", deps.now());
          return json({ ok: true });
        }
        if (action === "resume") {
          await resumePublishing(deps.db, g.admin.id);
          return json({ ok: true });
        }
        const result = await checkCredentials(publishDeps, g.admin.id);
        if (result.outcome === "ok")
          return json({ ok: true, username: result.username, quota: result.quota });
        const messages = {
          not_configured: "Instagram isn't configured (INSTAGRAM_USER_ID, INSTAGRAM_ACCESS_TOKEN).",
          mismatch: "The token belongs to a different Instagram account than INSTAGRAM_USER_ID.",
          error: "Instagram rejected the check. See the audit log for the error type.",
        } as const;
        return fail(result.outcome, messages[result.outcome], 409);
      }),

    /** POST /api/admin/publications { renderId } — put a rendered reel up for review. */
    queuePublication: (request: NextRequest) =>
      withErrors("POST /api/admin/publications", async () => {
        const g = await guard(request);
        if (g instanceof NextResponse) return g;
        const body = queueBody.safeParse(g.body);
        if (!body.success) throw new BadRequest('Body must be {"renderId": uuid}.');
        const result = await queueRender(publishDeps, g.admin.id, body.data.renderId);
        if (result.outcome === "not_found") return fail("not_found", "Render not found.", 404);
        if (result.outcome === "refused")
          return fail(result.reason, REVIEW_REFUSED[result.reason]!, 409);
        return json(
          { publication: { id: result.publication.id, status: result.publication.status } },
          201
        );
      }),

    /** POST /api/admin/publications/{id}/{approve|reject|cancel|retry} {} */
    publicationAction: (
      request: NextRequest,
      id: string,
      action: "approve" | "reject" | "cancel" | "retry"
    ) =>
      withErrors(`POST /api/admin/publications/[id]/${action}`, async () => {
        const g = await guard(request);
        if (g instanceof NextResponse) return g;
        if (!z.uuid().safeParse(id).success)
          return fail("not_found", "Publication not found.", 404);
        const run = {
          approve: approvePublication,
          reject: rejectPublication,
          cancel: cancelPublication,
          retry: retryPublication,
        }[action];
        const result = await run(publishDeps, g.admin.id, id);
        if (result.outcome === "not_found") return fail("not_found", "Publication not found.", 404);
        if (result.outcome === "refused")
          return fail(result.reason, REVIEW_REFUSED[result.reason]!, 409);
        return json({
          publication: { id: result.publication.id, status: result.publication.status },
        });
      }),

    /** POST /api/characters/{id}/reports { reason } (public) */
    report: (request: NextRequest, id: string) =>
      withErrors("POST /api/characters/[id]/reports", async () => {
        if (isCrossSiteRequest(request))
          return fail("forbidden", "Cross-site requests are not allowed.", 403);
        const body = reportBody.safeParse(await readJsonBody(request));
        if (!body.success)
          throw new BadRequest('Body must be {"reason": "OFFENSIVE" | "SPAM" | "OTHER"}.');
        const result = await createReport(deps, {
          characterId: id,
          reason: body.data.reason,
          ip: clientIp(request),
        });
        if (result.outcome === "rate_limited")
          return fail("rate_limited", "Too many reports. Try again later.", 429, {
            "Retry-After": String(result.retryAfterSeconds),
          });
        if (result.outcome === "not_found") return fail("not_found", "Character not found.", 404);
        return json({ ok: true }, 202);
      }),
  };
}

/** Streams a locally stored video, with single-range support for seeking. */
async function localVideoResponse(
  store: LocalVideoStore,
  key: string,
  request: NextRequest,
  downloadName: string | null
) {
  const { open, stat } = await import("node:fs/promises");
  let path: string;
  let size: number;
  try {
    path = store.pathFor(key);
    size = (await stat(path)).size;
  } catch {
    return fail("not_found", "Video not found.", 404);
  }
  const headers: Record<string, string> = {
    ...NO_STORE,
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
    ...(downloadName ? { "Content-Disposition": `attachment; filename="${downloadName}"` } : {}),
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  let start = 0;
  let end = size - 1;
  if (range && (range[1] || range[2])) {
    start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end || start >= size)
      return new NextResponse(null, {
        status: 416,
        headers: { ...headers, "Content-Range": `bytes */${size}` },
      });
    headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
  }
  const handle = await open(path);
  const length = end - start + 1;
  const buffer = Buffer.alloc(length);
  try {
    await handle.read(buffer, 0, length, start);
  } finally {
    await handle.close();
  }
  headers["Content-Length"] = String(length);
  return new NextResponse(buffer, { status: range && (range[1] || range[2]) ? 206 : 200, headers });
}

let defaultAdminApi: ReturnType<typeof createAdminApi> | null = null;

export function adminDeps(): AdminDeps {
  const config = loadServerConfig();
  return {
    db: getDb(),
    config,
    rateLimitStore: config.upstash
      ? new UpstashRateLimitStore(config.upstash.url, config.upstash.token)
      : new MemoryRateLimitStore(),
    now: () => new Date(),
  };
}

export async function adminRoute(
  name: string,
  run: (api: ReturnType<typeof createAdminApi>) => Promise<NextResponse>
) {
  try {
    defaultAdminApi ??= createAdminApi(adminDeps());
  } catch (error) {
    logFailure("admin_config_error", { route: name }, error);
    return fail("internal", "Something went wrong. Try again.", 500);
  }
  return run(defaultAdminApi);
}
