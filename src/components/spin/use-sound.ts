"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createSound, type Sound, type SoundStyle } from "@/lib/client/audio";

export const SOUND_STORAGE_KEY = "sd-sound";

type Preferences = { style: SoundStyle; muted: boolean };
const DEFAULTS: Preferences = { style: "casino", muted: false };

function readPreferences(): Preferences {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(SOUND_STORAGE_KEY) ?? "null") as unknown;
    if (parsed && typeof parsed === "object") {
      const p = parsed as Partial<Preferences>;
      return {
        style: p.style === "cinematic" ? "cinematic" : "casino",
        muted: p.muted === true,
      };
    }
  } catch {
    // Storage blocked or corrupt: use defaults.
  }
  return DEFAULTS;
}

function writePreferences(p: Preferences) {
  try {
    window.localStorage.setItem(SOUND_STORAGE_KEY, JSON.stringify(p));
  } catch {
    // Not remembered; still works for this visit.
  }
}

/**
 * Sound style and mute, remembered in localStorage (a functional preference, disclosed in
 * the cookie policy). Read after mount so server and client render the same markup.
 */
export function useSound(factory?: () => Sound) {
  const sound = useRef<Sound | null>(null);
  sound.current ??= factory ? factory() : createSound();
  const [prefs, setPrefs] = useState<Preferences>(DEFAULTS);

  useEffect(() => {
    setPrefs(readPreferences());
  }, []);

  useEffect(() => {
    sound.current!.setStyle(prefs.style);
    sound.current!.setMuted(prefs.muted);
  }, [prefs]);

  const update = useCallback((change: Partial<Preferences>) => {
    setPrefs((current) => {
      const next = { ...current, ...change };
      writePreferences(next);
      return next;
    });
  }, []);

  return {
    sound: sound.current,
    style: prefs.style,
    muted: prefs.muted,
    setStyle: (style: SoundStyle) => update({ style }),
    toggleMuted: () => update({ muted: !prefs.muted }),
  };
}
