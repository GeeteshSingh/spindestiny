import { NextRequest, type NextResponse } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CONSENT_COOKIE, CONSENT_POLICY_VERSION, parseConsent } from "@/lib/consent";
import type { Mailer } from "@/lib/contact/service";
import { createFormsApi } from "@/lib/forms/handlers";
import { MemoryRateLimitStore } from "@/lib/rate-limit/memory-store";
import { loadServerConfig } from "@/lib/server/config";
import { createTestDatabase } from "./helpers/database";

/** Phase 7: consent evidence and the contact relay over HTTP handlers. */

const ORIGIN = "http://localhost:3000";
let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
let send: ReturnType<typeof vi.fn<Mailer["send"]>>;
let api: ReturnType<typeof createFormsApi>;
const mailConfig = {
  host: "smtp.example.test",
  port: 587,
  user: "u",
  pass: "p",
  from: "noreply@example.test",
  to: "ops@example.test",
};

beforeAll(async () => {
  testDb = await createTestDatabase();
});
afterAll(async () => {
  await testDb?.drop();
});
beforeEach(async () => {
  await testDb.prisma.consentRecord.deleteMany();
  send = vi.fn<Mailer["send"]>(async () => {});
  api = createFormsApi({
    db: testDb.prisma,
    config: loadServerConfig({ NODE_ENV: "test" }),
    rateLimitStore: new MemoryRateLimitStore(),
    now: () => new Date("2026-10-14T06:00:00.000Z"),
    mailer: { send },
    mailConfig,
  });
});

function post(
  path: string,
  body: unknown,
  init: { headers?: Record<string, string>; contentType?: string; ip?: string } = {}
) {
  return new NextRequest(`${ORIGIN}${path}`, {
    method: "POST",
    headers: {
      origin: ORIGIN,
      "x-real-ip": init.ip ?? "198.51.100.60",
      "content-type": init.contentType ?? "application/json",
      ...init.headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
const json = async (r: NextResponse) => ({ status: r.status, body: await r.json() });

describe("POST /api/consent", () => {
  it("records the choice with the policy version and sets the cookie", async () => {
    const res = await api.consent(post("/api/consent", { advertising: false }));
    expect(res.status).toBe(200);
    const record = await testDb.prisma.consentRecord.findFirstOrThrow();
    expect(record).toMatchObject({ policyVersion: CONSENT_POLICY_VERSION, advertising: false });
    expect(Object.keys(record).sort()).toEqual(["advertising", "createdAt", "id", "policyVersion"]);
    const cookie = res.cookies.get(CONSENT_COOKIE)!;
    expect(parseConsent(cookie.value)).toEqual({ advertising: false });
    expect(cookie.value).toContain(record.id);
    expect(cookie).toMatchObject({ sameSite: "lax", path: "/" });
  });

  it("withdrawal is a new record; history is kept", async () => {
    await api.consent(post("/api/consent", { advertising: true }));
    await api.consent(post("/api/consent", { advertising: false }));
    const rows = await testDb.prisma.consentRecord.findMany({ orderBy: { createdAt: "asc" } });
    expect(rows.map((r) => r.advertising)).toEqual([true, false]);
  });

  it("rejects bad input, cross-site and non-JSON requests, and floods", async () => {
    expect((await api.consent(post("/api/consent", { advertising: "yes" }))).status).toBe(400);
    expect(
      (await api.consent(post("/api/consent", { advertising: true, analytics: true }))).status
    ).toBe(400);
    expect(
      (
        await api.consent(
          post(
            "/api/consent",
            { advertising: true },
            { headers: { origin: "https://evil.example" } }
          )
        )
      ).status
    ).toBe(403);
    expect(
      (
        await api.consent(
          post("/api/consent", "advertising=true", {
            contentType: "application/x-www-form-urlencoded",
          })
        )
      ).status
    ).toBe(415);
    const statuses = [];
    for (let i = 0; i < 31; i++)
      statuses.push(
        (await api.consent(post("/api/consent", { advertising: false }, { ip: "203.0.113.70" })))
          .status
      );
    expect(statuses.at(-1)).toBe(429);
  });
});

describe("POST /api/contact", () => {
  const valid = {
    email: "ada@example.test",
    topic: "data",
    message: "Please delete my report details.",
    acknowledged: true,
  };

  it("relays a plain-text email and stores nothing", async () => {
    const res = await json(
      await api.contact(
        post("/api/contact", { ...valid, message: "<script>alert(1)</script> please help" })
      )
    );
    expect(res.status).toBe(202);
    expect(send).toHaveBeenCalledTimes(1);
    const message = send.mock.calls[0]![0];
    expect(message).not.toHaveProperty("html");
    expect(message.text).toContain("<script>alert(1)</script> please help");
    expect(message.to).toBe("ops@example.test");
  });

  it("rejects header injection, missing acknowledgement and extra fields without sending", async () => {
    for (const body of [
      { ...valid, name: "x\r\nBcc: victim@example.test" },
      { ...valid, acknowledged: false },
      { ...valid, marketing: true },
    ])
      expect((await api.contact(post("/api/contact", body))).status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it("is honest when unavailable or failing", async () => {
    const unavailable = createFormsApi({
      db: testDb.prisma,
      config: loadServerConfig({ NODE_ENV: "test" }),
      rateLimitStore: new MemoryRateLimitStore(),
      now: () => new Date(),
      mailer: null,
      mailConfig: null,
    });
    expect((await unavailable.contact(post("/api/contact", valid))).status).toBe(503);
    send.mockRejectedValueOnce(new Error("smtp down"));
    expect((await api.contact(post("/api/contact", valid))).status).toBe(502);
  });
});
