/**
 * Consent categories and the `sd_consent` cookie (Phase 7). Shared by server and client.
 *
 * Only categories that are actually in use are offered: today none are (no analytics, ads
 * disabled), so no banner is shown. Advertising becomes a category only when
 * NEXT_PUBLIC_ADS_ENABLED is "true" (Phase 9). Strictly necessary storage (sd_session,
 * sd_admin, the sd-sound preference, sd_consent itself) never needs consent.
 */

export const CONSENT_COOKIE = "sd_consent";
/** Bump when the cookie policy's optional categories change; old choices are asked again. */
export const CONSENT_POLICY_VERSION = 1;
export const CONSENT_MAX_AGE_DAYS = 365;

export type ConsentCategory = "advertising";
export type ConsentChoices = Record<ConsentCategory, boolean>;

export function optionalCategories(
  env: { adsEnabled?: string | undefined } = { adsEnabled: process.env.NEXT_PUBLIC_ADS_ENABLED }
): ConsentCategory[] {
  return env.adsEnabled === "true" ? ["advertising"] : [];
}

/** Cookie value: "v{version}.ads{0|1}.{recordId}". */
export function serializeConsent(choices: ConsentChoices, recordId: string): string {
  return `v${CONSENT_POLICY_VERSION}.ads${choices.advertising ? 1 : 0}.${recordId}`;
}

/** Null when absent, malformed or from an older policy version (ask again). */
export function parseConsent(value: string | undefined | null): ConsentChoices | null {
  const match = /^v(\d+)\.ads([01])\.[0-9a-f-]{36}$/.exec(value ?? "");
  if (!match || Number(match[1]) !== CONSENT_POLICY_VERSION) return null;
  return { advertising: match[2] === "1" };
}

/** Whether a category may run. Non-essential means "no" until explicitly granted. */
export function allows(choices: ConsentChoices | null, category: ConsentCategory): boolean {
  return choices?.[category] === true;
}
