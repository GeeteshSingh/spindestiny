/**
 * Advertising adapter configuration (Phase 9). Disabled by default. Nothing is invented:
 * without a real publisher's script URL, client id and slot id, no ad code exists on the
 * page, even when NEXT_PUBLIC_ADS_ENABLED is "true". Values are public (NEXT_PUBLIC_*)
 * because the ad tag runs in the browser; secrets never go here.
 */

export type AdConfig = {
  /** https URL of the ad network's loader script (its origin must be in ADS_ALLOWED_ORIGINS). */
  scriptUrl: string;
  /** Publisher/client id issued by the network. */
  client: string;
  /** Ad unit/slot id issued by the network. */
  slot: string;
};

const ID = /^[A-Za-z0-9_-]{4,64}$/;

export function loadAdConfig(
  env: Record<string, string | undefined> = {
    NEXT_PUBLIC_ADS_ENABLED: process.env.NEXT_PUBLIC_ADS_ENABLED,
    NEXT_PUBLIC_AD_SCRIPT_URL: process.env.NEXT_PUBLIC_AD_SCRIPT_URL,
    NEXT_PUBLIC_AD_CLIENT: process.env.NEXT_PUBLIC_AD_CLIENT,
    NEXT_PUBLIC_AD_SLOT_ID: process.env.NEXT_PUBLIC_AD_SLOT_ID,
  }
): AdConfig | null {
  if (env.NEXT_PUBLIC_ADS_ENABLED !== "true") return null;
  const scriptUrl = env.NEXT_PUBLIC_AD_SCRIPT_URL?.trim() ?? "";
  const client = env.NEXT_PUBLIC_AD_CLIENT?.trim() ?? "";
  const slot = env.NEXT_PUBLIC_AD_SLOT_ID?.trim() ?? "";
  try {
    if (new URL(scriptUrl).protocol !== "https:") return null;
  } catch {
    return null;
  }
  if (!ID.test(client) || !ID.test(slot)) return null;
  return { scriptUrl, client, slot };
}
