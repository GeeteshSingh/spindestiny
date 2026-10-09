import { FlaskConical, Info, Lock } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "info" | "unavailable" | "sample";

const tones: Record<Tone, { icon: typeof Info; className: string }> = {
  info: { icon: Info, className: "border-hero/40 bg-hero-soft/40" },
  unavailable: { icon: Lock, className: "border-line-strong bg-surface" },
  sample: { icon: FlaskConical, className: "border-gold/50 bg-gold-soft/50" },
};

/** A status message that tells people plainly what does and doesn't work yet. */
export function Notice({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: Tone;
  title: string;
  children?: ReactNode;
  className?: string;
}) {
  const { icon: Icon, className: toneClass } = tones[tone];
  return (
    <div role="note" className={cn("flex gap-3 rounded-control border p-4", toneClass, className)}>
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-ink-muted" />
      <div>
        <p className="font-bold text-ink">{title}</p>
        {children ? <div className="mt-1 text-ink-muted">{children}</div> : null}
      </div>
    </div>
  );
}
