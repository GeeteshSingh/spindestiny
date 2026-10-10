const PUBLIC_ID = /^[0-9a-z]{12}$/;

/** Canonical public URL for a character: `/characters/{id}` on the site origin. */
export function canonicalCharacterUrl(id: string, origin: string, siteUrl?: string): string {
  if (!PUBLIC_ID.test(id)) throw new Error("Invalid character id");
  return new URL(`/characters/${id}`, siteUrl || origin).toString();
}

export type ShareData = { url: string; title: string; text: string };
export type ShareEnv = {
  share?: (data: ShareData) => Promise<void>;
  clipboard?: { writeText: (text: string) => Promise<void> };
};
/** shared: share sheet completed; cancelled: user dismissed it; copied: link on clipboard; manual: show the link to copy by hand. */
export type ShareOutcome = "shared" | "cancelled" | "copied" | "manual";

/** Shares only public data: the canonical URL, a title and a short text. */
export async function shareLink(data: ShareData, env: ShareEnv): Promise<ShareOutcome> {
  if (env.share) {
    try {
      await env.share({ url: data.url, title: data.title, text: data.text });
      return "shared";
    } catch (error) {
      if ((error as { name?: string })?.name === "AbortError") return "cancelled";
      // Not allowed or failed: fall back to copying.
    }
  }
  if (env.clipboard) {
    try {
      await env.clipboard.writeText(data.url);
      return "copied";
    } catch {
      return "manual";
    }
  }
  return "manual";
}
