/**
 * Player display names (ADR-036). Chosen before the first spin and shown publicly with the
 * character, so they are validated on the server: 2–24 characters, letters (any script),
 * digits, spaces and . _ ' -, starting and ending with a letter or digit. A short
 * blocklist rejects obvious abuse and names that impersonate the site; moderators can
 * still hide any character, and its name with it.
 */

export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 24;
/** Local-storage key that remembers the last name on this device (disclosed in the cookie policy). */
export const PLAYER_NAME_STORAGE_KEY = "sd-player-name";

export type DisplayNameProblem = "missing" | "length" | "characters" | "blocked";
export type DisplayNameCheck =
  { ok: true; name: string } | { ok: false; problem: DisplayNameProblem };

const ALLOWED = /^[\p{L}\p{N}](?:[\p{L}\p{M}\p{N} ._'-]*[\p{L}\p{M}\p{N}])?$/u;

// Matched anywhere in the folded name (letters and digits only, look-alike digits mapped).
const BLOCKED_PARTS = [
  "fuck",
  "shit",
  "cunt",
  "nigg",
  "faggot",
  "rapist",
  "nazi",
  "hitler",
  "whore",
  "slut",
  "bitch",
  "porn",
  "dick",
  "pussy",
  "asshole",
  "bastard",
  "retard",
  "chutiya",
  "chutia",
  "madarchod",
  "maderchod",
  "behenchod",
  "bhenchod",
  "bhosdi",
  "bhosri",
  "gandu",
  "harami",
  "randi",
  "lavda",
  "lauda",
  "lawda",
  "kutti",
];
// Matched against whole words only, because they occur inside ordinary names.
const BLOCKED_WORDS = ["ass", "cum", "fag", "lund", "gand", "sex", "kkk"];
// Names that would look official.
const RESERVED = [
  "admin",
  "administrator",
  "moderator",
  "mod",
  "spindestiny",
  "official",
  "support",
  "staff",
  "system",
  "owner",
];

const LOOKALIKES: Record<string, string> = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "@": "a",
  $: "s",
};

const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/[013457@$]/g, (c) => LOOKALIKES[c]!)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "");

/** Normalises (NFKC, trimmed, single spaces) and validates a display name. */
export function checkDisplayName(raw: unknown): DisplayNameCheck {
  if (typeof raw !== "string") return { ok: false, problem: "missing" };
  const name = raw.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (name.length === 0) return { ok: false, problem: "missing" };
  const length = [...name].length;
  if (length < DISPLAY_NAME_MIN || length > DISPLAY_NAME_MAX)
    return { ok: false, problem: "length" };
  if (!ALLOWED.test(name)) return { ok: false, problem: "characters" };

  const words = fold(name)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  const joined = words.join("");
  if (
    BLOCKED_PARTS.some((part) => joined.includes(part)) ||
    words.some((w) => BLOCKED_WORDS.includes(w)) ||
    RESERVED.includes(joined) ||
    words.some((w) => RESERVED.includes(w) && words.length <= 2)
  )
    return { ok: false, problem: "blocked" };
  return { ok: true, name };
}

export const DISPLAY_NAME_MESSAGES: Record<DisplayNameProblem, string> = {
  missing: "Enter a display name to spin.",
  length: `Use ${DISPLAY_NAME_MIN} to ${DISPLAY_NAME_MAX} characters.`,
  characters:
    "Use letters, numbers, spaces and . _ ' - only, starting and ending with a letter or number.",
  blocked: "Choose a different name. That one isn't allowed.",
};
