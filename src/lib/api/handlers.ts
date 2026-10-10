import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { toPublicCharacter } from "@/lib/characters/public-view";
import { getDb } from "@/lib/db";
import { cryptoRandom } from "@/lib/generation/random";
import { rulesV1 } from "@/lib/generation/rules-v1";
import { clientIp, isCrossSiteRequest } from "@/lib/http/request";
import { decodeCursor, encodeCursor } from "@/lib/leaderboard/cursor";
import { CURRENT_SEASON, listLeaderboard } from "@/lib/leaderboard/query";
import { MemoryRateLimitStore } from "@/lib/rate-limit/memory-store";
import { UpstashRateLimitStore } from "@/lib/rate-limit/upstash-store";
import { loadServerConfig } from "@/lib/server/config";
import { PUBLIC_ID_PATTERN } from "@/lib/sessions/crypto";
import {
  completeSession,
  getSession,
  revealWheel,
  startSession,
  type ServiceDeps,
} from "@/lib/sessions/service";
import { allWheelIds, type WheelId } from "@/lib/sessions/view";

export const SESSION_COOKIE = "sd_session";
export type ApiDeps = ServiceDeps;

type ErrorCode =
  | "invalid_request"
  | "forbidden"
  | "no_session"
  | "session_expired"
  | "not_found"
  | "rate_limited"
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

function withErrors(route: string, handler: () => Promise<NextResponse>): Promise<NextResponse> {
  return handler().catch((error: unknown) => {
    if (error instanceof BadRequest) return fail("invalid_request", error.message, 400);
    // Log the route and message only: never tokens, IPs or bodies.
    console.error("api_error", { route, message: (error as Error).message });
    return fail("internal", "Something went wrong. Try again.", 500);
  });
}

export function createApi(deps: ApiDeps) {
  const wheelIds = allWheelIds(deps.rules) as [WheelId, ...WheelId[]];
  const revealBody = z.strictObject({ wheel: z.enum(wheelIds) });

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
        if (!emptyBody.safeParse(await readJson(request)).success) {
          throw new BadRequest("This endpoint takes no body.");
        }
        const result = await startSession(deps, {
          cookieToken: sessionToken(request),
          idempotencyKey: key.data,
          ip: clientIp(request),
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
        return ok({ result: result.result, session: result.view });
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
        const notFound = () => fail("not_found", "Character not found.", 404);
        if (!PUBLIC_ID_PATTERN.test(id)) return notFound();
        const character = await deps.db.character.findFirst({
          where: { id, completedAt: { not: null }, hiddenAt: null },
        });
        if (!character) return notFound();
        return ok({ character: toPublicCharacter(deps.rules, character) });
      }),
  };
}

let defaultApi: ReturnType<typeof createApi> | null = null;

/** Production wiring. Config errors surface as 500s with a logged message. */
export function getApi() {
  if (!defaultApi) {
    const config = loadServerConfig();
    if (config.usingDevelopmentSecret) {
      console.warn("APP_HMAC_SECRET is not set; using an insecure development-only secret.");
    }
    if (config.production && !config.upstash) {
      console.warn("Upstash is not configured; rate limits are per server instance only.");
    }
    defaultApi = createApi({
      db: getDb(),
      config,
      rateLimitStore: config.upstash
        ? new UpstashRateLimitStore(config.upstash.url, config.upstash.token)
        : new MemoryRateLimitStore(),
      now: () => new Date(),
      rng: cryptoRandom,
      rules: rulesV1,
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
    console.error("api_config_error", { route: name, message: (error as Error).message });
    return fail("internal", "Something went wrong. Try again.", 500);
  }
  return run(api);
}
