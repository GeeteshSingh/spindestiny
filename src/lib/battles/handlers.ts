import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { CURRENT_RULES } from "@/lib/generation/rules";
import { logFailure } from "@/lib/server/log";
import { isCrossSiteRequest } from "@/lib/http/request";
import { initiateBattle, getBattle, listEligibleFighters, type BattleServiceDeps } from "./service";
import { FighterEligibilityError } from "./snapshot";
import { IdempotencyConflictError } from "./repository";

const NO_STORE = { "Cache-Control": "no-store" };

function ok(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

function fail(code: string, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status, headers: NO_STORE });
}

const characterIdSchema = z.string().regex(/^[0-9a-z]{12}$/);

const createBattleSchema = z.strictObject({
  heroCharacterId: characterIdSchema,
  villainCharacterId: characterIdSchema,
  idempotencyKey: z.string().uuid().optional(),
});

const eligibleQuerySchema = z.object({
  alignment: z
    .enum(["HERO", "VILLAIN", "hero", "villain"])
    .transform((v) => v.toUpperCase() as "HERO" | "VILLAIN"),
  cursor: characterIdSchema.optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

export function createBattleHandlers(deps?: BattleServiceDeps) {
  const getDeps = (): BattleServiceDeps => deps ?? { db: getDb(), rules: CURRENT_RULES };

  return {
    /** POST /api/battles — Initiates a deterministic 1v1 battle */
    createBattle: async (request: NextRequest) => {
      if (isCrossSiteRequest(request)) {
        return fail("forbidden", "Cross-site requests are not allowed.", 403);
      }

      let json: unknown;
      try {
        const text = await request.text();
        json = text.trim() === "" ? {} : JSON.parse(text);
      } catch {
        return fail("invalid_request", "Request body must be valid JSON.", 400);
      }

      const body = createBattleSchema.safeParse(json);
      if (!body.success) {
        return fail("invalid_request", "Invalid battle creation payload.", 400);
      }

      // Allow Idempotency-Key from header if not in body
      const headerKey = request.headers.get("idempotency-key");
      let idempotencyKey: string | null = body.data.idempotencyKey ?? null;

      if (headerKey !== null && headerKey !== undefined) {
        const parsedHeader = z.string().uuid().safeParse(headerKey);
        if (!parsedHeader.success) {
          return fail("invalid_request", "Idempotency-Key header must be a valid UUID.", 400);
        }
        if (idempotencyKey && idempotencyKey !== parsedHeader.data) {
          return fail("invalid_request", "Idempotency-Key header and body do not match.", 400);
        }
        idempotencyKey = parsedHeader.data;
      }

      try {
        const result = await initiateBattle(getDeps(), {
          heroCharacterId: body.data.heroCharacterId,
          villainCharacterId: body.data.villainCharacterId,
          idempotencyKey,
        });
        return ok(result, result.isReplay ? 200 : 201);
      } catch (error) {
        if (error instanceof FighterEligibilityError) {
          if (error.code === "not_found") {
            return fail("not_found", error.message, 404);
          }
          return fail("invalid_request", error.message, 400);
        }
        if (error instanceof IdempotencyConflictError) {
          return fail("conflict", error.message, 409);
        }
        logFailure("create_battle_failed", {}, error);
        return fail("internal", "Failed to process battle simulation.", 500);
      }
    },

    /** GET /api/battles/eligible-characters — Lists characters available for combat */
    listEligible: async (request: NextRequest) => {
      const searchParams = Object.fromEntries(request.nextUrl.searchParams.entries());
      const query = eligibleQuerySchema.safeParse(searchParams);
      if (!query.success) {
        return fail("invalid_request", "Invalid query parameters for eligible characters.", 400);
      }

      try {
        const result = await listEligibleFighters(getDeps(), {
          alignment: query.data.alignment,
          cursor: query.data.cursor,
          limit: query.data.limit,
        });
        return ok(result);
      } catch (error) {
        logFailure("list_eligible_failed", {}, error);
        return fail("internal", "Failed to retrieve eligible characters.", 500);
      }
    },

    /** GET /api/battles/[publicId] — Retrieves a saved battle replay */
    getBattleByPublicId: async (_request: NextRequest, publicId: string) => {
      if (!characterIdSchema.safeParse(publicId).success) {
        return fail("not_found", "Battle not found.", 404);
      }

      try {
        const battle = await getBattle(getDeps(), publicId);
        if (!battle) {
          return fail("not_found", "Battle not found.", 404);
        }
        return ok(battle);
      } catch (error) {
        logFailure("get_battle_failed", { publicId }, error);
        return fail("internal", "Failed to retrieve battle.", 500);
      }
    },
  };
}
