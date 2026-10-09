import { wheels } from "@/config/wheels";
import { cn } from "@/lib/cn";
import { wheelIcons } from "./wheel-icons";

const SIZE = 400;
const C = SIZE / 2;
const OUTER = 190;
const INNER = 92;

function polar(radius: number, angle: number) {
  const rad = ((angle - 90) * Math.PI) / 180;
  return { x: C + radius * Math.cos(rad), y: C + radius * Math.sin(rad) };
}

function segmentPath(start: number, end: number) {
  const a = polar(OUTER, start);
  const b = polar(OUTER, end);
  const c = polar(INNER, end);
  const d = polar(INNER, start);
  const large = end - start > 180 ? 1 : 0;
  return `M${a.x} ${a.y} A${OUTER} ${OUTER} 0 ${large} 1 ${b.x} ${b.y} L${c.x} ${c.y} A${INNER} ${INNER} 0 ${large} 0 ${d.x} ${d.y} Z`;
}

/**
 * Decorative wheel made of one segment per attribute wheel.
 * Purely illustrative — it never shows or implies an outcome.
 */
export function DestinyWheel({ className, drift = true }: { className?: string; drift?: boolean }) {
  const step = 360 / wheels.length;
  return (
    <div aria-hidden className={cn("relative aspect-square", className)}>
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className={cn("size-full", drift && "motion-safe:animate-wheel-drift")}
      >
        <defs>
          <radialGradient id="dw-hub" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#1b2347" />
            <stop offset="100%" stopColor="#0a0e1f" />
          </radialGradient>
        </defs>
        <circle cx={C} cy={C} r={OUTER + 6} fill="none" stroke="#3d4a85" strokeWidth="1" />
        {wheels.map((wheel, i) => {
          const start = i * step;
          const isStat = wheel.kind === "stat";
          const Icon = wheelIcons[wheel.id];
          const mid = polar((OUTER + INNER) / 2, start + step / 2);
          return (
            <g key={wheel.id}>
              <path
                d={segmentPath(start + 0.8, start + step - 0.8)}
                fill={isStat ? "#0e3a4a" : "#2d1f5c"}
                stroke={isStat ? "#22d3ee" : "#a78bfa"}
                strokeOpacity="0.55"
                strokeWidth="1.2"
              />
              {Icon ? (
                <Icon
                  x={mid.x - 14}
                  y={mid.y - 14}
                  width={28}
                  height={28}
                  color={isStat ? "#22d3ee" : "#a78bfa"}
                  strokeWidth={1.6}
                />
              ) : null}
            </g>
          );
        })}
        <circle cx={C} cy={C} r={INNER - 8} fill="url(#dw-hub)" stroke="#3d4a85" />
        <circle cx={C} cy={C} r={18} fill="none" stroke="#e0b354" strokeWidth="2" />
        <circle cx={C} cy={C} r={5} fill="#e0b354" />
      </svg>
      {/* Fixed pointer — stays put while the wheel drifts. */}
      <svg
        viewBox="0 0 24 24"
        className="absolute top-0 left-1/2 w-[7%] -translate-x-1/2 -translate-y-1/3"
      >
        <path d="M12 22 3 4h18z" fill="#e0b354" />
      </svg>
    </div>
  );
}
