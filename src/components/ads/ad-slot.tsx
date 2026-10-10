"use client";

import Script from "next/script";
import { useEffect, useState } from "react";
import { ConsentGate } from "@/components/legal/consent";
import { loadAdConfig, type AdConfig } from "@/lib/ads/config";

/** Height reserved for the unit while it loads, so the page doesn't jump (CLS). */
const RESERVED_HEIGHT = "min-h-[250px]";
/** If the ad hasn't loaded by then, the slot collapses; no retries (Phase 9). */
const LOAD_TIMEOUT_MS = 8000;

/**
 * A clearly labelled display-ad slot. Renders nothing unless ads are enabled and fully
 * configured AND the visitor has accepted advertising cookies. If the network's script is
 * blocked, fails or times out, the slot disappears and the game carries on; nothing is
 * retried, faked or reported as an impression.
 */
export function AdSlot({ config = loadAdConfig() }: { config?: AdConfig | null }) {
  if (!config) return null;
  return (
    <ConsentGate category="advertising">
      <AdUnit config={config} />
    </ConsentGate>
  );
}

function AdUnit({ config }: { config: AdConfig }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    if (state !== "loading") return;
    const timer = setTimeout(() => setState("failed"), LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [state]);

  if (state === "failed") return null;
  return (
    <aside
      aria-label="Advertisement"
      className={`flex flex-col items-center gap-2 rounded-card border border-line p-3 ${RESERVED_HEIGHT}`}
      data-testid="ad-slot"
    >
      <p className="text-xs tracking-wide text-ink-faint">Advertisement</p>
      <ins
        className="adsbygoogle block w-full"
        data-ad-client={config.client}
        data-ad-slot={config.slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
      <Script
        id="ad-network"
        src={config.scriptUrl}
        strategy="afterInteractive"
        crossOrigin="anonymous"
        onLoad={() => {
          setState("ready");
          try {
            const w = window as unknown as { adsbygoogle?: unknown[] };
            (w.adsbygoogle = w.adsbygoogle ?? []).push({});
          } catch {
            setState("failed");
          }
        }}
        onError={() => setState("failed")}
      />
    </aside>
  );
}
