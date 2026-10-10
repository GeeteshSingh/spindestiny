"use client";

import { HandHeart } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * Optional, voluntary UPI support (Phase 7). Rendered only when a valid UPI ID and
 * recipient are configured. It is a plain link: no tracking, no request to our server,
 * no "thank you" state (the site can't know whether a payment happened).
 */
export function SupportSection({
  donation,
  link,
}: {
  donation: { upiId: string; recipient: string };
  link: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <section
      aria-labelledby="support-title"
      className="rounded-card border border-line bg-surface p-5"
      data-testid="support-section"
    >
      <h2 id="support-title" className="flex items-center gap-2 font-bold text-ink">
        <HandHeart aria-hidden className="size-5 text-ink-muted" />
        Enjoyed your character?
      </h2>
      <p className="mt-2 max-w-[60ch] text-ink-muted">
        If you&apos;d like to support my next project, a voluntary contribution is appreciated. It
        goes to <strong className="text-ink">{donation.recipient}</strong> (UPI ID{" "}
        <code className="text-ink">{donation.upiId}</code>). It doesn&apos;t change your character,
        your odds, rarity or ranking, and it isn&apos;t a tax-deductible donation. The site
        can&apos;t confirm UPI payments, so nothing is recorded here.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <a
          href={link}
          className="inline-flex min-h-11 items-center rounded-control border border-line-strong px-4 font-bold text-ink hover:bg-surface-raised"
        >
          Support via UPI
        </a>
        <Button
          variant="secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(donation.upiId);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          Copy UPI ID
        </Button>
        <p role="status" className="self-center text-sm text-ink-muted">
          {copied ? "UPI ID copied." : ""}
        </p>
      </div>
    </section>
  );
}
