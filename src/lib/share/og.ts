import { alignmentOdds } from "@/lib/generation/odds";
import { CURRENT_RULES } from "@/lib/generation/rules";

const ALIGNMENT_COLOURS: Record<string, string> = {
  hero: "#22d3ee",
  villain: "#a78bfa",
  antihero: "#a9b0d3",
};

/** The odds shown on the image, read from the rules the server uses (never hard-coded). */
export function shareImageChips() {
  return alignmentOdds(CURRENT_RULES).map((a) => ({
    label: `${a.label} ${a.percent}`,
    color: ALIGNMENT_COLOURS[a.id] ?? "#e8eaf6",
  }));
}
