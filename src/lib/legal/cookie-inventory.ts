import { ADMIN_COOKIE } from "@/lib/admin/service";
import { CONSENT_COOKIE, CONSENT_MAX_AGE_DAYS } from "@/lib/consent";
import { SESSION_COOKIE } from "@/lib/api/handlers";
import { PLAYER_NAME_STORAGE_KEY } from "@/lib/players/display-name";

/**
 * Every cookie and browser-storage item the site uses (Phase 7). The cookie policy renders
 * this list, and a unit test checks it against the names the code actually uses, so the
 * disclosure can't drift from reality.
 */

export const SOUND_STORAGE_NAME = "sd-sound";
export const PLAYER_NAME_STORAGE_NAME = PLAYER_NAME_STORAGE_KEY;

export type Row = {
  name: string;
  kind: string;
  purpose: string;
  provider: string;
  duration: string;
  classification: string;
};

export const COOKIE_INVENTORY: Row[] = [
  {
    name: SESSION_COOKIE,
    kind: "Cookie (HttpOnly, SameSite=Lax, Secure on the live site)",
    purpose:
      "Resume an unfinished character and stop one start request creating two characters. Holds a random value; we store only its hash.",
    provider: "SpinDestiny (first party)",
    duration: "7 days from starting a character",
    classification: "Strictly necessary",
  },
  {
    name: ADMIN_COOKIE,
    kind: "Cookie (HttpOnly, SameSite=Strict, Secure on the live site)",
    purpose: "Keeps a moderator signed in to the admin area. Never set for visitors.",
    provider: "SpinDestiny (first party)",
    duration: "Up to 8 hours, or until sign-out",
    classification: "Strictly necessary",
  },
  {
    name: CONSENT_COOKIE,
    kind: "Cookie (SameSite=Lax)",
    purpose:
      "Remembers your choice about optional cookies. Set only when optional cookies are offered and you choose.",
    provider: "SpinDestiny (first party)",
    duration: `${CONSENT_MAX_AGE_DAYS} days`,
    classification: "Strictly necessary",
  },
  {
    name: SOUND_STORAGE_NAME,
    kind: "Local storage",
    purpose:
      "Remembers your sound setting (on or off, casino or cinematic) on the spin page. Never sent to us.",
    provider: "SpinDestiny (first party)",
    duration: "Until you clear site data",
    classification: "Functional, requested by you",
  },
  {
    name: PLAYER_NAME_STORAGE_NAME,
    kind: "Local storage",
    purpose:
      "Remembers the display name you last used, so you don't have to type it again. The name itself is sent only when you start a character.",
    provider: "SpinDestiny (first party)",
    duration: "Until you clear site data",
    classification: "Functional, requested by you",
  },
];
