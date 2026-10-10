const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/**
 * "10 Oct 2026" in UTC. Server-rendered only, and fixed to UTC so the output never
 * depends on the server's time zone (ADR-022).
 */
export function formatDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}

/** "Uncommon", "Hero" etc. from the API's lowercase ids. */
export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "a rare villain", "an uncommon hero", "an epic hero". */
export function withArticle(phrase: string): string {
  return `${/^[aeiou]/i.test(phrase) ? "an" : "a"} ${phrase}`;
}
