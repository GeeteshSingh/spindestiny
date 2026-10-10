import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  CONSENT_COOKIE,
  CONSENT_MAX_AGE_DAYS,
  CONSENT_POLICY_VERSION,
  serializeConsent,
} from "@/lib/consent";
import {
  contactSchema,
  loadMailConfig,
  sendContact,
  type MailConfig,
  type Mailer,
} from "@/lib/contact/service";
import { getDb } from "@/lib/db";
import { clientIp, isCrossSiteRequest } from "@/lib/http/request";
import { admit } from "@/lib/rate-limit/limiter";
import { MemoryRateLimitStore } from "@/lib/rate-limit/memory-store";
import type { RateLimitStore } from "@/lib/rate-limit/store";
import { UpstashRateLimitStore } from "@/lib/rate-limit/upstash-store";
import { loadServerConfig, type ServerConfig } from "@/lib/server/config";
import { hashIp } from "@/lib/sessions/crypto";
import type { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { logError } from "@/lib/server/log";

/** Consent and contact endpoints (Phase 7). Same guards as the rest of the API. */

const NO_STORE = { "Cache-Control": "no-store" };
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { ...NO_STORE, ...headers } });
const fail = (code: string, message: string, status: number, headers?: Record<string, string>) =>
  json({ error: { code, message } }, status, headers);

export type FormsDeps = {
  db: PrismaClient;
  config: ServerConfig;
  rateLimitStore: RateLimitStore;
  now: () => Date;
  mailer: Mailer | null;
  mailConfig: MailConfig | null;
};

async function body(request: NextRequest): Promise<unknown | NextResponse> {
  if (isCrossSiteRequest(request))
    return fail("forbidden", "Cross-site requests are not allowed.", 403);
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json"))
    return fail("unsupported_media_type", "Send JSON (Content-Type: application/json).", 415);
  const text = await request.text();
  if (text.length > 20_000) return fail("invalid_request", "Request too large.", 413);
  try {
    return JSON.parse(text || "{}");
  } catch {
    return fail("invalid_request", "Request body must be JSON.", 400);
  }
}

const consentBody = z.strictObject({ advertising: z.boolean() });

export function createFormsApi(deps: FormsDeps) {
  return {
    /** POST /api/consent { advertising } — records the choice and sets sd_consent. */
    consent: async (request: NextRequest) => {
      try {
        const parsed = await body(request);
        if (parsed instanceof NextResponse) return parsed;
        const choice = consentBody.safeParse(parsed);
        if (!choice.success)
          return fail("invalid_request", "Body must be {advertising: boolean}.", 400);
        try {
          const decision = await admit(
            deps.rateLimitStore,
            `consent:${hashIp(deps.config.hmacSecret, clientIp(request))}`,
            [{ limit: 30, windowMs: 60 * 60 * 1000 }],
            randomUUID(),
            deps.now().getTime()
          );
          if (!decision.allowed)
            return fail("rate_limited", "Too many requests. Try again later.", 429, {
              "Retry-After": String(decision.retryAfterSeconds),
            });
        } catch (error) {
          logError("rate_limit_store_error", {}, error);
        }
        const record = await deps.db.consentRecord.create({
          data: {
            policyVersion: CONSENT_POLICY_VERSION,
            advertising: choice.data.advertising,
            createdAt: deps.now(),
          },
        });
        const response = json({ advertising: choice.data.advertising });
        response.cookies.set(CONSENT_COOKIE, serializeConsent(choice.data, record.id), {
          httpOnly: false, // read by the page to decide whether optional scripts may load
          secure: deps.config.secureCookies,
          sameSite: "lax",
          path: "/",
          maxAge: CONSENT_MAX_AGE_DAYS * 24 * 60 * 60,
        });
        return response;
      } catch (error) {
        logError("forms_api_error", { route: "POST /api/consent" }, error);
        return fail("internal", "Something went wrong. Try again.", 500);
      }
    },

    /** POST /api/contact — relays a plain-text email; never stored. */
    contact: async (request: NextRequest) => {
      try {
        const parsed = await body(request);
        if (parsed instanceof NextResponse) return parsed;
        const input = contactSchema.safeParse(parsed);
        if (!input.success)
          return fail(
            "invalid_request",
            "Check the form: a valid email, a topic, a message of 10–4,000 characters, and the privacy notice acknowledgement are required.",
            400
          );
        const result = await sendContact(
          {
            mailer: deps.mailer,
            config: deps.mailConfig,
            rateLimitStore: deps.rateLimitStore,
            hmacSecret: deps.config.hmacSecret,
            now: deps.now,
          },
          input.data,
          clientIp(request)
        );
        switch (result.outcome) {
          case "sent":
          case "ignored":
            return json({ ok: true }, 202);
          case "unavailable":
            return fail("unavailable", "The contact form isn't available right now.", 503);
          case "failed":
            return fail("send_failed", "Your message couldn't be sent. Try again later.", 502);
          case "rate_limited":
            return fail("rate_limited", "Too many messages. Try again later.", 429, {
              "Retry-After": String(result.retryAfterSeconds),
            });
        }
      } catch (error) {
        logError("forms_api_error", { route: "POST /api/contact" }, error);
        return fail("internal", "Something went wrong. Try again.", 500);
      }
    },
  };
}

/** Nodemailer SMTP transport (text-only messages). */
async function smtpMailer(config: MailConfig): Promise<Mailer> {
  const { createTransport } = await import("nodemailer");
  const transport = createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    auth: { user: config.user, pass: config.pass },
  });
  return {
    async send(message) {
      await transport.sendMail({ ...message, html: undefined });
    },
  };
}

let defaultApi: ReturnType<typeof createFormsApi> | null = null;

export async function formsRoute(
  run: (api: ReturnType<typeof createFormsApi>) => Promise<NextResponse>
) {
  try {
    if (!defaultApi) {
      const config = loadServerConfig();
      const mailConfig = loadMailConfig();
      defaultApi = createFormsApi({
        db: getDb(),
        config,
        rateLimitStore: config.upstash
          ? new UpstashRateLimitStore(config.upstash.url, config.upstash.token)
          : new MemoryRateLimitStore(),
        now: () => new Date(),
        mailConfig,
        mailer: mailConfig ? await smtpMailer(mailConfig) : null,
      });
    }
  } catch (error) {
    logError("forms_config_error", {}, error);
    return fail("internal", "Something went wrong. Try again.", 500);
  }
  return run(defaultApi);
}
