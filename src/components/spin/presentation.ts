import { wheels } from "@/config/wheels";
import { rulesV1 } from "@/lib/generation/rules-v1";
import type { WheelPresentation } from "./wheel-card";

/**
 * Public display data for each wheel, built on the server. Labels only: no outcomes,
 * which come exclusively from the session API.
 */
export function wheelPresentation(): WheelPresentation[] {
  const bandLabels = Object.fromEntries(rulesV1.statBands.map((b) => [b.id, b.label]));
  const tierLabels = Object.fromEntries(rulesV1.tiers.map((t) => [t.id, t.label]));
  return wheels.map((wheel) => {
    const traitWheel = rulesV1.traitWheels.find((w) => w.id === wheel.id);
    return {
      id: wheel.id,
      label: wheel.label,
      description: wheel.description,
      kind: wheel.id === "alignment" ? "alignment" : wheel.kind === "stat" ? "stat" : "trait",
      options: traitWheel ? traitWheel.options.map((o) => o.label) : [],
      bandLabels,
      tierLabels,
    };
  });
}
