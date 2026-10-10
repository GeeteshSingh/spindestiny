/**
 * The wheels a player spins, as planned for the generation engine.
 * Presentation-only: ranges, values and weights are defined by the versioned
 * generation config in a later phase, not here.
 */
export type WheelKind = "stat" | "trait";

export type WheelDefinition = {
  id: string;
  label: string;
  kind: WheelKind;
  description: string;
};

export const wheels: WheelDefinition[] = [
  {
    id: "alignment",
    label: "Alignment",
    kind: "trait",
    description:
      "Hero, villain or antihero, revealed last. Heroes and villains also join their own leaderboard.",
  },
  {
    id: "strength",
    label: "Strength",
    kind: "stat",
    description: "How hard your character hits and how much they can lift.",
  },
  {
    id: "speed",
    label: "Speed",
    kind: "stat",
    description: "How quickly they move, react and strike first.",
  },
  {
    id: "intelligence",
    label: "Intelligence",
    kind: "stat",
    description: "Strategy, cunning and how fast they learn.",
  },
  {
    id: "durability",
    label: "Durability",
    kind: "stat",
    description: "How much punishment they can absorb.",
  },
  {
    id: "stamina",
    label: "Stamina",
    kind: "stat",
    description: "How long they can keep fighting.",
  },
  {
    id: "luck",
    label: "Luck",
    kind: "stat",
    description: "The odds bending in their favour, or against them.",
  },
  {
    id: "power",
    label: "Primary power",
    kind: "trait",
    description: "The ability they are known for.",
  },
  {
    id: "ability",
    label: "Secondary ability",
    kind: "trait",
    description: "A supporting skill that changes how the power plays out.",
  },
  {
    id: "weapon",
    label: "Weapon",
    kind: "trait",
    description: "What they carry into a fight. Not always helpful.",
  },
  {
    id: "companion",
    label: "Companion",
    kind: "trait",
    description: "A pet or ally that follows them everywhere.",
  },
];
