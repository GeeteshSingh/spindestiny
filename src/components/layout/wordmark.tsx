import Link from "next/link";

export function Wordmark() {
  return (
    <Link href="/" className="group inline-flex min-h-11 items-center gap-2.5 rounded-md">
      <svg
        aria-hidden
        viewBox="0 0 32 32"
        className="size-8 transition-transform duration-500 motion-safe:group-hover:rotate-45"
      >
        <circle cx="16" cy="16" r="14" fill="#15130f" stroke="#9a907c" strokeWidth="1.5" />
        <path
          d="M16 2v28M2 16h28M6.1 6.1l19.8 19.8M25.9 6.1 6.1 25.9"
          stroke="#efe7d6"
          strokeOpacity=".6"
        />
        <circle cx="16" cy="16" r="4" fill="#c4e05a" />
      </svg>
      <span className="font-display text-2xl font-bold tracking-tight text-ink">SpinDestiny</span>
    </Link>
  );
}
