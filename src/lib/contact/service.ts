import { randomUUID } from "node:crypto";
import { z } from "zod";
import { admit } from "@/lib/rate-limit/limiter";
import type { RateLimitStore } from "@/lib/rate-limit/store";
import { hashIp } from "@/lib/sessions/crypto";

/**
 * Contact form (Phase 7). Messages are relayed by email as plain text and never stored.
 * Without SMTP settings and a recipient, the form is not offered at all.
 */

import { CONTACT_TOPICS, type ContactTopic } from "./topics";
import { logError } from "@/lib/server/log";

export { CONTACT_TOPICS, type ContactTopic };

const singleLine = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((v) => !/[\r\n\u0000-\u001f\u007f]/.test(v), "Must be a single line.");

export const contactSchema = z.strictObject({
  name: singleLine(100).optional().default(""),
  email: z.email().max(254),
  topic: z.enum(Object.keys(CONTACT_TOPICS) as [ContactTopic, ...ContactTopic[]]),
  message: z
    .string()
    .trim()
    .min(10)
    .max(4000)
    .refine(
      (v) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v),
      "Invalid characters."
    ),
  /** Acknowledges the privacy notice (not marketing consent; there is none). */
  acknowledged: z.literal(true),
  /** Honeypot: must stay empty. */
  website: z.string().max(0).optional().default(""),
});
export type ContactInput = z.infer<typeof contactSchema>;

export type MailConfig = {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
  to: string;
};

export function loadMailConfig(
  env: Record<string, string | undefined> = process.env
): MailConfig | null {
  const parsed = z
    .object({
      SMTP_HOST: z.string().trim().min(1),
      SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
      SMTP_USER: z.string().min(1),
      SMTP_PASS: z.string().min(1),
      SMTP_FROM: z.email(),
      CONTACT_RECIPIENT_EMAIL: z.email(),
    })
    .safeParse(env);
  if (!parsed.success) return null;
  const d = parsed.data;
  return {
    host: d.SMTP_HOST,
    port: d.SMTP_PORT,
    user: d.SMTP_USER,
    pass: d.SMTP_PASS,
    from: d.SMTP_FROM,
    to: d.CONTACT_RECIPIENT_EMAIL,
  };
}

export type Mailer = {
  send(message: {
    from: string;
    to: string;
    replyTo: string;
    subject: string;
    text: string;
  }): Promise<void>;
};

/** Plain-text body: the message is never interpreted as HTML anywhere. */
export function composeMessage(input: ContactInput, config: Pick<MailConfig, "from" | "to">) {
  return {
    from: config.from,
    to: config.to,
    replyTo: input.email,
    subject: `[SpinDestiny] ${CONTACT_TOPICS[input.topic]}`,
    text: [
      `Topic: ${CONTACT_TOPICS[input.topic]}`,
      `From: ${input.name || "(no name given)"} <${input.email}>`,
      "",
      input.message,
      "",
      "— Sent from the SpinDestiny contact form. The sender acknowledged the privacy notice.",
    ].join("\n"),
  };
}

export type ContactResult =
  | { outcome: "sent" }
  | { outcome: "ignored" } // honeypot filled: pretend success without sending
  | { outcome: "unavailable" }
  | { outcome: "failed" }
  | { outcome: "rate_limited"; retryAfterSeconds: number };

export async function sendContact(
  deps: {
    mailer: Mailer | null;
    config: MailConfig | null;
    rateLimitStore: RateLimitStore;
    hmacSecret: string;
    now: () => Date;
  },
  input: ContactInput,
  ip: string
): Promise<ContactResult> {
  if (!deps.mailer || !deps.config) return { outcome: "unavailable" };
  if (input.website) return { outcome: "ignored" };
  try {
    const decision = await admit(
      deps.rateLimitStore,
      `contact:${hashIp(deps.hmacSecret, ip)}`,
      [{ limit: 5, windowMs: 60 * 60 * 1000 }],
      randomUUID(),
      deps.now().getTime()
    );
    if (!decision.allowed)
      return { outcome: "rate_limited", retryAfterSeconds: decision.retryAfterSeconds };
  } catch (error) {
    logError("rate_limit_store_error", {}, error);
  }
  try {
    await deps.mailer.send(composeMessage(input, deps.config));
    return { outcome: "sent" };
  } catch (error) {
    logError("contact_send_failed", {}, error);
    return { outcome: "failed" };
  }
}
