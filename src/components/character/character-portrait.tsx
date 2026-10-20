"use client";

import { useState } from "react";
import { CharacterCrest } from "./character-crest";
import type { Alignment } from "../ui/badge";
import { cn } from "@/lib/cn";

export function CharacterPortrait({
  name,
  alignment,
  portraitUrl,
  className,
}: {
  name: string;
  alignment: Alignment;
  portraitUrl?: string | null;
  className?: string;
}) {
  const [loadFailed, setLoadFailed] = useState(false);

  // If valid portrait URL exists and hasn't failed, render it
  if (portraitUrl && !loadFailed) {
    return (
      <div
        className={cn("relative overflow-hidden bg-surface-raised", className)}
        data-testid="character-portrait"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={portraitUrl}
          alt={name}
          onError={() => setLoadFailed(true)}
          className="size-full object-cover"
        />
      </div>
    );
  }

  // Consistent theme-fitting fallback: SpinDestiny Grimoire Crest
  return (
    <div
      className={cn("relative overflow-hidden bg-surface-raised", className)}
      data-testid="character-portrait-fallback"
    >
      <CharacterCrest alignment={alignment} className="size-full" />
    </div>
  );
}
