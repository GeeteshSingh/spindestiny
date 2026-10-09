import type { Alignment } from "../ui/badge";

/** Original placeholder artwork: an alignment crest. Replaced by character art in a later phase. */
export function CharacterCrest({
  alignment,
  className,
}: {
  alignment: Alignment;
  className?: string;
}) {
  const hero = alignment === "hero";
  const main = hero ? "#22d3ee" : "#a78bfa";
  const soft = hero ? "#0e3a4a" : "#2d1f5c";
  return (
    <svg aria-hidden viewBox="0 0 200 200" className={className}>
      <defs>
        <radialGradient id={`crest-glow-${alignment}`} cx="50%" cy="40%" r="60%">
          <stop offset="0%" stopColor={main} stopOpacity="0.35" />
          <stop offset="100%" stopColor={main} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="200" height="200" fill={soft} />
      <rect width="200" height="200" fill={`url(#crest-glow-${alignment})`} />
      {/* Shield */}
      <path
        d="M100 28 152 46v46c0 34-22 60-52 78-30-18-52-44-52-78V46z"
        fill="#0a0e1f"
        stroke={main}
        strokeWidth="3"
      />
      {hero ? (
        <path d="M100 60l10 22 24 3-18 16 5 24-21-12-21 12 5-24-18-16 24-3z" fill={main} />
      ) : (
        <path
          d="M100 58c-20 0-32 14-32 32 0 12 6 20 14 25v15h36v-15c8-5 14-13 14-25 0-18-12-32-32-32zm-12 30a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm24 0a7 7 0 1 1 0 14 7 7 0 0 1 0-14z"
          fill={main}
        />
      )}
      <circle cx="100" cy="158" r="4" fill="#e0b354" />
    </svg>
  );
}
