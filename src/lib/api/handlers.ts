import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { findPublicCharacter } from "@/lib/characters/public-query";
import { getDb } from "@/lib/db";
import { cryptoRandom } from "@/lib/generation/random";
import { ANTIHERO_PATHS } from "@/lib/characters/alignment";
import { CURRENT_RULES } from "@/lib/generation/rules";
import { analyticsConfig, type AnalyticsConfig } from "@/lib/analytics/config";
import { countryCode, optedOut, parseAttributionHeader } from "@/lib/analytics/normalize";
import { clientIp, isCrossSiteRequest } from "@/lib/http/request";
import { decodeCursor, encodeCursor } from "@/lib/leaderboard/cursor";
import { CURRENT_SEASON, listLeaderboard } from "@/lib/leaderboard/query";
import { MemoryRateLimitStore } from "@/lib/rate-limit/memory-store";
import { UpstashRateLimitStore } from "@/lib/rate-limit/upstash-store";
import { loadServerConfig } from "@/lib/server/config";
import {
  chooseAntiheroPath,
  completeSession,
  getSession,
  revealWheel,
  startSession,
  type ServiceDeps,
  type SessionAttribution,
} from "@/lib/sessions/service";
import { allWheelIds, type WheelId } from "@/lib/sessions/view";
import { logFailure, logWarning } from "@/lib/server/log";
import { checkDisplayName, DISPLAY_NAME_MESSAGES } from "@/lib/players/display-name";

export const SESSION_COOKIE = "sd_session";
export type ApiDeps = ServiceDeps;

type ErrorCode =
  | "invalid_request"
  | "forbidden"
  | "no_session"
  | "session_expired"
  | "not_found"
  | "rate_limited"
  | "out_of_order"
  | "choice_locked"
  | "choice_unavailable"
  | "internal";

const NO_STORE = { "Cache-Control": "no-store" };

function ok(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

function fail(
  code: ErrorCode,
  message: string,
  status: number,
  headers: Record<string, string> = {}
) {
  return NextResponse.json(
    { error: { code, message } },
    { status, headers: { ...NO_STORE, ...headers } }
  );
}

const rateLimited = (retryAfterSeconds: number) =>
  fail("rate_limited", "Too many requests. Try again shortly.", 429, {
    "Retry-After": String(retryAfterSeconds),
  });

class BadRequest extends Error {}

/** Parses an optional JSON body. Empty body → undefined. Anything unparsable → BadRequest. */
async function readJson(request: NextRequest): Promise<unknown> {
  const text = await request.text();
  if (text.trim() === "") return undefined;
  try {
    return JSON.parse(text);
  } catch {
    throw new BadRequest("Request body must be JSON.");
  }
}

/** Endpoints that take no input accept no body or `{}` — never scores, stats or rarity. */
const emptyBody = z.union([z.undefined(), z.strictObject({})]);
const idempotencyKey = z.uuid();
/** POST /api/sessions takes only the player's display name (ADR-036). */
const startBody = z.strictObject({ playerName: z.string().max(200) });

function withErrors(route: string, handler: () => Promise<NextResponse>): Promise<NextResponse> {
  return handler().catch((error: unknown) => {
    if (error instanceof BadRequest) return fail("invalid_request", error.message, 400);
    // Log the route and message only: never tokens, IPs or bodies.
    logFailure("api_error", { route }, error);
    return fail("internal", "Something went wrong. Try again.", 500);
  });
}

/**
 * Owner analytics (ADR-035): where this visit came from, for the new session. Only when
 * analytics is enabled and the visitor hasn't opted out; anything malformed is dropped.
 * Never rejects or changes a game request.
 */
export function sessionAttribution(
  request: NextRequest,
  config: AnalyticsConfig
): SessionAttribution | null {
  if (!config.enabled || optedOut(request.headers)) return null;
  const parsed = parseAttributionHeader(request.headers.get("x-sd-attribution"));
  if (!parsed) return null;
  return { ...parsed, country: countryCode(request.headers, config.countryHeader) };
}

export function createApi(deps: ApiDeps) {
  const wheelIds = allWheelIds(deps.rules) as [WheelId, ...WheelId[]];
  const revealBody = z.strictObject({ wheel: z.enum(wheelIds) });
  const pathBody = z.strictObject({ path: z.enum(ANTIHERO_PATHS as ["save", "destroy"]) });

  function setSessionCookie(response: NextResponse, token: string, expiresAt: Date) {
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: deps.config.secureCookies,
      sameSite: "lax",
      path: "/",
      expires: expiresAt,
    });
    return response;
  }

  const sessionToken = (request: NextRequest) => request.cookies.get(SESSION_COOKIE)?.value;
  const forbidden = () => fail("forbidden", "Cross-site requests are not allowed.", 403);

  return {
    /** POST /api/sessions — start, resume or replay. Requires an Idempotency-Key header. */
    startSession: (request: NextRequest) =>
      withErrors("POST /api/sessions", async () => {
        if (isCrossSiteRequest(request)) return forbidden();
        const key = idempotencyKey.safeParse(request.headers.get("idempotency-key") ?? undefined);
        if (!key.success) throw new BadRequest("Idempotency-Key header must be a UUID.");
        const body = startBody.safeParse(await readJson(request));
        if (!body.success) throw new BadRequest('The body must be {"playerName": string}.');
        const name = checkDisplayName(body.data.playerName);
        if (!name.ok) throw new BadRequest(DISPLAY_NAME_MESSAGES[name.problem]);
        const result = await startSession(deps, {
          playerName: name.name,
          cookieToken: sessionToken(request),
          idempotencyKey: key.data,
          ip: clientIp(request),
          attribution: sessionAttribution(request, analyticsConfig()),
        });
        if (result.outcome === "rate_limited") return rateLimited(result.retryAfterSeconds);
        const response = ok(
          { outcome: result.outcome, session: result.view },
          result.outcome === "created" ? 201 : 200
        );
        return setSessionCookie(response, result.token, result.expiresAt);
      }),

    /** GET /api/sessions/current — resume: revealed results only. */
    getCurrentSession: (request: NextRequest) =>
      withErrors("GET /api/sessions/current", async () => {
        const view = await getSession(deps, sessionToken(request));
        if (!view) return fail("no_session", "No session found.", 404);
        if (view.status === "expired")
          return fail("session_expired", "This session has expired.", 410);
        return ok({ session: view });
      }),

    /** POST /api/sessions/current/reveals { wheel } */
    reveal: (request: NextRequest) =>
      withErrors("POST /api/sessions/current/reveals", async () => {
        if (isCrossSiteRequest(request)) return forbidden();
        const body = revealBody.safeParse(await readJson(request));
        if (!body.success)
          throw new BadRequest(`Body must be {"wheel": one of ${wheelIds.join(", ")}}.`);
        const result = await revealWheel(deps, sessionToken(request), body.data.wheel);
        if (result.outcome === "rate_limited") return rateLimited(result.retryAfterSeconds);
        if (result.outcome === "not_found") return fail("no_session", "No session found.", 404);
        if (result.outcome === "expired")
          return fail("session_expired", "This session has expired.", 410);
        if (result.outcome === "out_of_order")
          return fail(
            "out_of_order",
            "Wheels are revealed in order: the six stats, the four traits, then alignment.",
            409
          );
        return ok({ result: result.result, session: result.view });
      }),

    /** POST /api/sessions/current/antihero-path { path } — permanent Antihero choice. */
    antiheroPath: (request: NextRequest) =>
      withErrors("POST /api/sessions/current/antihero-path", async () => {
        if (isCrossSiteRequest(request)) return forbidden();
        const body = pathBody.safeParse(await readJson(request));
        if (!body.success) throw new BadRequest('Body must be {"path": "save" | "destroy"}.');
        const result = await chooseAntiheroPath(deps, sessionToken(request), body.data.path);
        if (result.outcome === "rate_limited") return rateLimited(result.retryAfterSeconds);
        if (result.outcome === "not_found") return fail("no_session", "No session found.", 404);
        if (result.outcome === "expired")
          return fail("session_expired", "This session has expired.", 410);
        if (result.outcome === "choice_locked")
          return fail("choice_locked", "This character's path has already been chosen.", 409);
        if (result.outcome === "choice_unavailable")
          return fail(
            "choice_unavailable",
            "A path can only be chosen for an Antihero once every wheel is revealed.",
            409
          );
        return ok({ session: result.view });
      }),

    /** POST /api/sessions/current/complete — reveal everything remaining. */
    complete: (request: NextRequest) =>
      withErrors("POST /api/sessions/current/complete", async () => {
        if (isCrossSiteRequest(request)) return forbidden();
        if (!emptyBody.safeParse(await readJson(request)).success) {
          throw new BadRequest("This endpoint takes no body.");
        }
        const result = await completeSession(deps, sessionToken(request));
        if (result.outcome === "rate_limited") return rateLimited(result.retryAfterSeconds);
        if (result.outcome === "not_found") return fail("no_session", "No session found.", 404);
        if (result.outcome === "expired")
          return fail("session_expired", "This session has expired.", 410);
        return ok({ session: result.view });
      }),

    /** GET /api/leaderboards?board=all|heroes|villains&limit=1..50&cursor=… */
    leaderboard: (request: NextRequest) =>
      withErrors("GET /api/leaderboards", async () => {
        const params = Object.fromEntries(request.nextUrl.searchParams);
        const query = z
          .strictObject({
            board: z.enum(["all", "heroes", "villains"]).default("all"),
            limit: z.coerce.number().int().min(1).max(50).default(25),
            cursor: z.string().optional(),
          })
          .safeParse(params);
        if (!query.success) throw new BadRequest("Invalid leaderboard query.");
        const cursor = query.data.cursor === undefined ? null : decodeCursor(query.data.cursor);
        if (query.data.cursor !== undefined && !cursor) throw new BadRequest("Invalid cursor.");
        const page = await listLeaderboard(deps.db, {
          board: query.data.board,
          cursor,
          limit: query.data.limit,
        });
        return ok({
          board: query.data.board,
          season: CURRENT_SEASON,
          entries: page.entries,
          nextCursor: page.next ? encodeCursor(page.next) : null,
        });
      }),

    /** GET /api/characters/{id} — completed, visible characters only. */
    character: (_request: NextRequest, id: string) =>
      withErrors("GET /api/characters/[id]", async () => {
        const character = await findPublicCharacter(deps.db, deps.rules, id);
        if (!character) return fail("not_found", "Character not found.", 404);
        return ok({ character });
      }),
  };
}

let defaultApi: ReturnType<typeof createApi> | null = null;

/** Production wiring. Config errors surface as 500s with a logged message. */
export function getApi() {
  if (!defaultApi) {
    const config = loadServerConfig();
    if (config.usingDevelopmentSecret) {
      logWarning("APP_HMAC_SECRET is not set; using an insecure development-only secret.");
    }
    if (config.production && !config.upstash) {
      logWarning("Upstash is not configured; rate limits are per server instance only.");
    }
    defaultApi = createApi({
      db: getDb(),
      config,
      rateLimitStore: config.upstash
        ? new UpstashRateLimitStore(config.upstash.url, config.upstash.token)
        : new MemoryRateLimitStore(),
      now: () => new Date(),
      rng: cryptoRandom,
      rules: CURRENT_RULES,
    });
  }
  return defaultApi;
}

/** Wraps a route so configuration failures return a generic 500 instead of crashing. */
export async function route(
  name: string,
  run: (api: ReturnType<typeof createApi>) => Promise<NextResponse>
) {
  let api: ReturnType<typeof createApi>;
  try {
    api = getApi();
  } catch (error) {
    logFailure("api_config_error", { route: name }, error);
    return fail("internal", "Something went wrong. Try again.", 500);
  }
  return run(api);
}
