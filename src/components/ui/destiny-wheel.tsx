import { wheels } from "@/config/wheels";
import { cn } from "@/lib/cn";
import { polarPoint, ringSegmentPath, roundCoord } from "@/lib/svg-geometry";
import { wheelIcons } from "./wheel-icons";

const SIZE = 400;
const C = SIZE / 2;
const OUTER = 190;
const INNER = 92;

const polar = (radius: number, angle: number) => polarPoint(C, C, radius, angle);

/**
 * Decorative wheel made of one segment per attribute wheel.
 * Purely illustrative — it never shows or implies an outcome.
 */
export function DestinyWheel({
  className,
  drift = true,
  wheelClassName,
}: {
  className?: string;
  drift?: boolean;
  /** Classes for the rotating wheel only (the pointer stays fixed), e.g. a roulette spin. */
  wheelClassName?: string;
}) {
  const step = 360 / wheels.length;
  // Engraved scale: a fine tick every 3°, a long one at each wheel boundary.
  const ticks = Array.from({ length: 120 }, (_, i) => i * 3);
  return (
    <div aria-hidden className={cn("relative aspect-square", className)}>
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className={cn("size-full", drift && "motion-safe:animate-wheel-drift", wheelClassName)}
      >
        <circle cx={C} cy={C} r={OUTER + 8} className="fill-night-deep stroke-line-strong" />
        <circle
          cx={C}
          cy={C}
          r={OUTER + 3}
          className="fill-none stroke-ink-faint"
          strokeWidth="0.6"
        />
        {ticks.map((angle) => {
          const major = angle % step === 0;
          const a = polar(OUTER + 3, angle);
          const b = polar(OUTER - (major ? 10 : 4), angle);
          return (
            <line
              key={angle}
              x1={roundCoord(a.x)}
              y1={roundCoord(a.y)}
              x2={roundCoord(b.x)}
              y2={roundCoord(b.y)}
              className={major ? "stroke-ink-muted" : "stroke-line-strong"}
              strokeWidth={major ? 1.2 : 0.8}
            />
          );
        })}
        {wheels.map((wheel, i) => {
          const start = i * step;
          const Icon = wheelIcons[wheel.id];
          const mid = polar((OUTER - 12 + INNER) / 2, start + step / 2);
          return (
            <g key={wheel.id}>
              <path
                d={ringSegmentPath(C, C, OUTER - 12, INNER, start + 0.6, start + step - 0.6)}
                className={
                  i % 2 === 0 ? "fill-surface stroke-line" : "fill-surface-raised stroke-line"
                }
                strokeWidth="1"
              />
              {Icon ? (
                <Icon
                  x={roundCoord(mid.x - 13)}
                  y={roundCoord(mid.y - 13)}
                  width={26}
                  height={26}
                  className={wheel.kind === "stat" ? "text-ink-muted" : "text-ink"}
                  strokeWidth={1.4}
                />
              ) : null}
            </g>
          );
        })}
        <circle cx={C} cy={C} r={INNER - 6} className="fill-night stroke-line-strong" />
        <circle
          cx={C}
          cy={C}
          r={INNER - 18}
          className="fill-none stroke-line"
          strokeDasharray="2 5"
        />
        <circle cx={C} cy={C} r={16} className="fill-none stroke-ink-faint" strokeWidth="1.2" />
        <circle cx={C} cy={C} r={4} className="fill-ink" />
      </svg>
      {/* Fixed pointer — stays put while the wheel turns. The one place lime decorates. */}
      <svg
        viewBox="0 0 24 24"
        className="absolute top-0 left-1/2 w-[7%] -translate-x-1/2 -translate-y-1/3"
      >
        <path d="M12 22 4 3h16z" className="fill-accent stroke-night-deep" strokeWidth="1" />
      </svg>
    </div>
  );
}
