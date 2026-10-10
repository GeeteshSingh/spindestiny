import { wheels } from "@/config/wheels";
import { CURRENT_RULES as rules } from "@/lib/generation/rules";
import type { WheelPresentation } from "./wheel-card";

/**
 * Public display data for each wheel, built on the server. Labels only: no outcomes,
 * which come exclusively from the session API.
 */
export function wheelPresentation(): WheelPresentation[] {
  const bandLabels = Object.fromEntries(rules.statBands.map((b) => [b.id, b.label]));
  const tierLabels = Object.fromEntries(rules.tiers.map((t) => [t.id, t.label]));
  return wheels.map((wheel) => {
    const traitWheel = rules.traitWheels.find((w) => w.id === wheel.id);
    return {
      id: wheel.id,
      label: wheel.label,
      description: wheel.description,
      kind: wheel.id === "alignment" ? "alignment" : wheel.kind === "stat" ? "stat" : "trait",
      options: traitWheel
        ? traitWheel.options.map((o) => o.label)
        : wheel.id === "alignment"
          ? rules.alignments.map((a) => a.label)
          : [],
      bandLabels,
      tierLabels,
    };
  });
}
