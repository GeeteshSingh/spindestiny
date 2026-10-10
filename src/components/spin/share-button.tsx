"use client";

import { Share2 } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { trackShare } from "@/lib/client/analytics";
import { shareLink, type ShareOutcome } from "@/lib/client/share";

const messages: Record<Exclude<ShareOutcome, "cancelled">, string> = {
  shared: "Shared.",
  copied: "Link copied to your clipboard.",
  manual: "Couldn't copy automatically. Copy the link below.",
};

/** Shares only the public character URL. Falls back to clipboard, then manual copy. */
export function ShareButton({ url, title, text }: { url: string; title: string; text: string }) {
  const [outcome, setOutcome] = useState<ShareOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const fieldId = useId();

  async function onShare() {
    if (busy) return;
    setBusy(true);
    setOutcome(null);
    const nav = typeof navigator === "undefined" ? undefined : navigator;
    const result = await shareLink(
      { url, title, text },
      {
        share: nav?.share ? (data) => nav.share(data) : undefined,
        clipboard: nav?.clipboard?.writeText ? nav.clipboard : undefined,
      }
    );
    setOutcome(result);
    setBusy(false);
    if (result === "shared" || result === "copied") trackShare(result);
  }

  return (
    <div className="flex flex-col gap-3">
      <Button onClick={onShare} aria-busy={busy || undefined}>
        <Share2 aria-hidden className="size-4" />
        Share character
      </Button>
      <p role="status" className="min-h-6 text-sm text-ink-muted">
        {outcome && outcome !== "cancelled" ? messages[outcome] : ""}
      </p>
      {outcome === "manual" ? (
        <div>
          <label htmlFor={fieldId} className="text-sm font-bold text-ink">
            Character link
          </label>
          <input
            id={fieldId}
            readOnly
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            className="mt-1 w-full rounded-control border border-line-strong bg-night-deep px-3 py-2 text-ink"
          />
        </div>
      ) : null}
    </div>
  );
}
