"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createBattleSound, type BattleSound } from "@/lib/client/battle-audio";
import { SOUND_STORAGE_KEY } from "@/components/spin/use-sound";

export function useBattleSound(factory?: () => BattleSound) {
  const soundRef = useRef<BattleSound | null>(null);
  soundRef.current ??= factory ? factory() : createBattleSound();

  const [muted, setMutedState] = useState(false);

  // Read saved preference from sd-sound on client mount
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(SOUND_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (typeof parsed?.muted === "boolean") {
          setMutedState(parsed.muted);
          soundRef.current?.setMuted(parsed.muted);
        }
      }
    } catch {
      // Storage unavailable or blocked
    }
  }, []);

  // Update muted state and sync with localStorage
  const toggleMuted = useCallback(() => {
    setMutedState((prev) => {
      const next = !prev;
      soundRef.current?.setMuted(next);
      try {
        const currentRaw = window.localStorage.getItem(SOUND_STORAGE_KEY);
        const parsed = currentRaw ? JSON.parse(currentRaw) : {};
        window.localStorage.setItem(
          SOUND_STORAGE_KEY,
          JSON.stringify({ ...parsed, muted: next })
        );
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, []);

  // Cleanup active audio nodes on unmount
  useEffect(() => {
    return () => {
      soundRef.current?.stopAll();
    };
  }, []);

  return {
    sound: soundRef.current,
    muted,
    toggleMuted,
  };
}
