"use client";

import { HandHeart } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Donation } from "@/lib/server/business";
import type { QrCode } from "@/lib/server/upi-qr";
import { UpiQr } from "./upi-qr";

/**
 * Optional, voluntary UPI support. A QR code and a plain `upi://pay` link (no amount):
 * no tracking, no request to our server, and no "thank you" state, because the site
 * can't know whether a payment happened.
 */
export function SupportSection({
  donation,
  link,
  qr,
  title = "Enjoyed your character?",
}: {
  donation: Donation;
  link: string;
  qr: QrCode;
  title?: string;
}) {
  const [copied, setCopied] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <section
      aria-labelledby="support-title"
      className="rounded-card border border-line bg-surface p-5"
      data-testid="support-section"
    >
      <h2 id="support-title" className="flex items-center gap-2 font-bold text-ink">
        <HandHeart aria-hidden className="size-5 text-ink-muted" />
        {title}
      </h2>
      <div className="mt-3 flex flex-wrap items-start gap-6">
        <UpiQr qr={qr} label={`QR code to pay the UPI ID ${donation.upiId}`} />
        <div className="max-w-[46ch] flex-1">
          <p className="text-ink-muted">
            SpinDestiny is free, and always will be. If you&apos;d like to chip in anyway, scan the
            code with any UPI app or use the UPI ID below. It&apos;s entirely voluntary: you choose
            the amount, and it never changes a character, the odds, rarity or rankings.
          </p>
          <p className="mt-3 text-ink">
            UPI ID:{" "}
            <code className="text-ink" data-testid="upi-id">
              {donation.upiId}
            </code>
            {donation.recipient ? <> ({donation.recipient})</> : null}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button
              variant="secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(donation.upiId);
                  setCopied("copied");
                } catch {
                  setCopied("failed");
                }
              }}
            >
              Copy UPI ID
            </Button>
            <a
              href={link}
              className="inline-flex min-h-11 items-center rounded-control border border-line-strong px-4 font-bold text-ink hover:bg-surface-raised"
            >
              Open in a UPI app
            </a>
            <p role="status" className="text-sm text-ink-muted">
              {copied === "copied"
                ? "UPI ID copied."
                : copied === "failed"
                  ? "Couldn't copy automatically. Select the UPI ID above to copy it."
                  : ""}
            </p>
          </div>
          <p className="mt-3 text-sm text-ink-faint">
            The site can&apos;t see or confirm UPI payments and records nothing about them.
          </p>
        </div>
      </div>
    </section>
  );
}
