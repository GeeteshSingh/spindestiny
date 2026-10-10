// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
  composeMessage,
  contactSchema,
  loadMailConfig,
  sendContact,
  type Mailer,
} from "@/lib/contact/service";
import { MemoryRateLimitStore } from "@/lib/rate-limit/memory-store";

const valid = {
  name: "Ada",
  email: "ada@example.test",
  topic: "support",
  message: "The share button did nothing on my phone.",
  acknowledged: true,
};
const config = {
  host: "smtp.example.test",
  port: 587,
  user: "u",
  pass: "p",
  from: "noreply@example.test",
  to: "ops@example.test",
};

describe("contact validation", () => {
  it("accepts a normal message", () => {
    expect(contactSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    ["header injection in name", { name: "Ada\r\nBcc: victim@example.test" }],
    ["header injection in email", { email: "ada@example.test\nBcc: x@y.z" }],
    ["unknown topic", { topic: "marketing" }],
    ["too short", { message: "hi" }],
    ["too long", { message: "x".repeat(4001) }],
    ["no acknowledgement", { acknowledged: false }],
    ["extra field", { marketing: true }],
    ["control characters", { message: "hello\u0000 world, a message" }],
  ])("rejects %s", (_label, change) => {
    expect(contactSchema.safeParse({ ...valid, ...change }).success).toBe(false);
  });
});

describe("contact email", () => {
  it("is plain text: markup stays literal text, never HTML", () => {
    const payload = '<script>alert(1)</script><img src=x onerror="alert(2)">';
    const input = contactSchema.parse({ ...valid, name: "Eve", message: `Hi ${payload}` });
    const message = composeMessage(input, config);
    expect(message).not.toHaveProperty("html");
    expect(message.text).toContain(payload); // delivered verbatim as text, not rendered
    expect(message.replyTo).toBe("ada@example.test");
    expect(message.subject).toBe("[SpinDestiny] Problem with the site or a character");
    expect(message.subject).not.toMatch(/[\r\n]/);
  });

  it("is unavailable without SMTP settings (nothing pretends to send)", async () => {
    expect(loadMailConfig({})).toBeNull();
    const result = await sendContact(
      {
        mailer: null,
        config: null,
        rateLimitStore: new MemoryRateLimitStore(),
        hmacSecret: "s",
        now: () => new Date(),
      },
      contactSchema.parse(valid),
      "198.51.100.1"
    );
    expect(result).toEqual({ outcome: "unavailable" });
  });

  it("sends, ignores honeypot submissions, reports failures honestly, and rate limits", async () => {
    const send = vi.fn<Mailer["send"]>(async () => {});
    const deps = {
      mailer: { send },
      config,
      rateLimitStore: new MemoryRateLimitStore(),
      hmacSecret: "s",
      now: () => new Date(),
    };
    expect(await sendContact(deps, contactSchema.parse(valid), "198.51.100.2")).toEqual({
      outcome: "sent",
    });
    expect(
      await sendContact(deps, contactSchema.parse({ ...valid, website: "" }), "198.51.100.2")
    ).toEqual({ outcome: "sent" });
    const bot = { ...contactSchema.parse(valid), website: "http://spam.example" };
    expect(await sendContact(deps, bot, "198.51.100.3")).toEqual({ outcome: "ignored" });
    expect(send).toHaveBeenCalledTimes(2);

    const failing = {
      ...deps,
      mailer: { send: vi.fn(async () => Promise.reject(new Error("smtp down"))) },
    };
    expect(await sendContact(failing, contactSchema.parse(valid), "198.51.100.4")).toEqual({
      outcome: "failed",
    });

    const statuses = [];
    for (let i = 0; i < 6; i++)
      statuses.push((await sendContact(deps, contactSchema.parse(valid), "198.51.100.9")).outcome);
    expect(statuses).toEqual(["sent", "sent", "sent", "sent", "sent", "rate_limited"]);
  });

  it("loads SMTP settings only when complete and valid", () => {
    expect(
      loadMailConfig({
        SMTP_HOST: "smtp.example.test",
        SMTP_USER: "u",
        SMTP_PASS: "p",
        SMTP_FROM: "noreply@example.test",
        CONTACT_RECIPIENT_EMAIL: "ops@example.test",
      })
    ).toMatchObject({ port: 587, to: "ops@example.test" });
    expect(
      loadMailConfig({
        SMTP_HOST: "x",
        SMTP_USER: "u",
        SMTP_PASS: "p",
        SMTP_FROM: "bad",
        CONTACT_RECIPIENT_EMAIL: "ops@example.test",
      })
    ).toBeNull();
  });
});
