import { siteConfig } from "@/config/site";
import { secretConfigured } from "./bearer";
import { z } from "zod";

/**
 * Operator identity, contact and donation settings (Phase 7). Read from the environment on
 * the server. Nothing is ever invented: a missing value is reported as missing, the page
 * says so, and the admin overview lists it as a launch blocker.
 */

const text = (max: number) => z.string().trim().min(1).max(max);
const optional = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    schema.optional()
  );

/** UPI virtual payment address: handle@provider (NPCI format, conservatively). */
/** A real calendar date in YYYY-MM-DD form (rejects 2026-02-31, 2026-13-01, …). */
export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const UPI_ID_PATTERN = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/;

const schema = z.object({
  OPERATOR_NAME: optional(text(120)),
  OPERATOR_ADDRESS: optional(text(300)),
  SUPPORT_EMAIL: optional(z.email().max(254)),
  SUPPORT_PHONE: optional(text(40)),
  GRIEVANCE_OFFICER_NAME: optional(text(120)),
  GRIEVANCE_EMAIL: optional(z.email().max(254)),
  GOVERNING_LAW: optional(text(120)),
  POLICY_EFFECTIVE_DATE: optional(z.string().refine(isCalendarDate, "Not a real YYYY-MM-DD date")),
  UPI_ID: optional(z.string().trim().regex(UPI_ID_PATTERN)),
  UPI_RECIPIENT_NAME: optional(text(60)),
});

export type Business = {
  operatorName: string | null;
  operatorAddress: string | null;
  supportEmail: string | null;
  supportPhone: string | null;
  grievanceOfficer: string | null;
  grievanceEmail: string | null;
  governingLaw: string | null;
  policyEffectiveDate: string | null;
  /** Set POLICY_LEGAL_REVIEW_COMPLETED=true only after a qualified review of the policies. */
  legalReviewCompleted: boolean;
  /** The daily retention clean-up can run (CRON_SECRET is usable; see secretConfigured). */
  cleanupScheduled: boolean;
  /** Optional UPI support; null when switched off or misconfigured. */
  donation: Donation | null;
  /** Items required before launch that aren't configured (for the admin overview). */
  launchBlockers: string[];
  /** Settings present but invalid (ignored, never partially used). */
  invalid: string[];
};

export function loadBusiness(env: Record<string, string | undefined> = process.env): Business {
  const invalid: string[] = [];
  const values: Record<string, string | undefined> = {};
  for (const key of Object.keys(schema.shape) as (keyof typeof schema.shape)[]) {
    const parsed = schema.shape[key].safeParse(env[key]);
    if (parsed.success) values[key] = parsed.data as string | undefined;
    else invalid.push(key);
  }
  // Donations: on by default with the operator's UPI ID (site config); UPI_ID overrides
  // it, DONATIONS_ENABLED=false switches them off. An invalid UPI_ID disables donations
  // rather than silently falling back to the default.
  const upiId = invalid.includes("UPI_ID")
    ? null
    : (values.UPI_ID ??
      (UPI_ID_PATTERN.test(siteConfig.donationUpiId) ? siteConfig.donationUpiId : null));
  const donation =
    env.DONATIONS_ENABLED !== "false" && upiId
      ? { upiId, recipient: values.UPI_RECIPIENT_NAME ?? null }
      : null;

  const launchBlockers: string[] = [];
  const need = (key: string, label: string) => {
    if (!values[key]) launchBlockers.push(label);
  };
  need("OPERATOR_NAME", "Operator legal name (OPERATOR_NAME)");
  need("OPERATOR_ADDRESS", "Operator contact address (OPERATOR_ADDRESS)");
  need("SUPPORT_EMAIL", "Support email (SUPPORT_EMAIL)");
  need("GRIEVANCE_OFFICER_NAME", "Grievance officer name (GRIEVANCE_OFFICER_NAME)");
  need("GRIEVANCE_EMAIL", "Grievance contact email (GRIEVANCE_EMAIL)");
  need("GOVERNING_LAW", "Governing law / jurisdiction (GOVERNING_LAW)");
  need("POLICY_EFFECTIVE_DATE", "Policy effective date (POLICY_EFFECTIVE_DATE)");
  for (const key of invalid) launchBlockers.push(`Invalid value for ${key}`);

  return {
    operatorName: values.OPERATOR_NAME ?? null,
    operatorAddress: values.OPERATOR_ADDRESS ?? null,
    supportEmail: values.SUPPORT_EMAIL ?? null,
    supportPhone: values.SUPPORT_PHONE ?? null,
    grievanceOfficer: values.GRIEVANCE_OFFICER_NAME ?? null,
    grievanceEmail: values.GRIEVANCE_EMAIL ?? null,
    governingLaw: values.GOVERNING_LAW ?? null,
    policyEffectiveDate: values.POLICY_EFFECTIVE_DATE ?? null,
    legalReviewCompleted: env.POLICY_LEGAL_REVIEW_COMPLETED === "true",
    // Same rule the cron endpoints use to accept requests.
    cleanupScheduled: secretConfigured(env.CRON_SECRET),
    donation,
    launchBlockers,
    invalid,
  };
}

export type Donation = { upiId: string; recipient: string | null };

/**
 * A standard UPI payment intent: `upi://pay?pa=<UPI ID>&cu=INR`, plus `pn` only when a
 * recipient name is configured. No amount (the donor chooses) and no note. It opens a
 * UPI app; the site can't see whether a payment happened.
 */
export function upiLink(donation: Donation): string {
  const params = new URLSearchParams({ pa: donation.upiId });
  if (donation.recipient) params.set("pn", donation.recipient);
  params.set("cu", "INR");
  // URLSearchParams encodes "@" as %40; UPI apps accept both, but keep the VPA readable.
  return `upi://pay?${params.toString().replace(/%40/g, "@")}`;
}
