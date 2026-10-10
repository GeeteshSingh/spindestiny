/**
 * Reaction catalogue for the automated roulette (Phase 4 Amendment A, ADR-026).
 *
 * Presentation only: reactions are chosen after a result is revealed and never feed
 * back into generation, score, rarity, alignment or ranking. All lines are original.
 * Keep them about the fictional character; never about real people or groups.
 *
 * Stat lines are keyed by value band; trait lines by tier (with optional per-wheel
 * lines). Every key has fallbacks, so every possible result has a reaction (tested).
 */

export type StatBandKey = "abysmal" | "weak" | "average" | "strong" | "elite";

/** Value bands for reactions (independent of the rules' stat bands). */
export const REACTION_BANDS: { key: StatBandKey; min: number; max: number }[] = [
  { key: "abysmal", min: 1, max: 10 },
  { key: "weak", min: 11, max: 30 },
  { key: "average", min: 31, max: 60 },
  { key: "strong", min: 61, max: 85 },
  { key: "elite", min: 86, max: 100 },
];

type StatId = "strength" | "speed" | "intelligence" | "durability" | "stamina" | "luck";
type TierKey = "common" | "uncommon" | "rare" | "legendary";
type TraitWheel = "power" | "ability" | "weapon" | "companion";

export const STAT_REACTIONS: Record<StatId, Partial<Record<StatBandKey, string[]>>> = {
  strength: {
    abysmal: [
      "Bro loses a fight with a revolving door 💀",
      "Opening a jar is a two-person job now.",
    ],
    weak: ["Lifts. Mostly emotional baggage.", "Could arm-wrestle a pigeon. Could also lose."],
    strong: ["Doors don't open for this one. They apologise.", "Carries the team. Literally."],
    elite: ["Gravity filed a complaint.", "Punches first, physics asks questions later."],
  },
  speed: {
    abysmal: ["Arrives fashionably late to everything, including the plot.", "Snails are lapping."],
    weak: ["Fast enough to miss the bus every time.", "Running is more of a suggestion."],
    strong: ["Blink and you'll miss the entrance.", "Already left before you said goodbye."],
    elite: [
      "Bro doesn't run. The laws of physics negotiate.",
      "Shows up yesterday to beat the traffic.",
    ],
  },
  intelligence: {
    abysmal: [
      "Villain origin story sponsored by bad decisions.",
      "Thinks a battle plan is a type of lunch.",
    ],
    weak: ["Reads the instructions after it explodes.", "Brains: technically present."],
    strong: ["Has a plan. And a backup plan. And snacks.", "Solves the riddle before it's asked."],
    elite: ["Chess? Already won, three moves ago.", "The smartest person in every timeline."],
  },
  durability: {
    abysmal: ["Paper cuts are a boss fight.", "Made of glass and good intentions."],
    weak: ["Bruises like a peach in a backpack.", "Plot twist: needs a helmet indoors."],
    strong: ["Shrugs off hits like bad reviews.", "The wall broke. The character didn't."],
    elite: ["Bro is the final boss of the final boss.", "Damage? Never heard of her."],
  },
  stamina: {
    abysmal: ["Needs a nap after the opening credits.", "One flight of stairs. Two rest stops."],
    weak: ["Sprints for three seconds, narrates it for ten minutes.", "Runs on fumes and hope."],
    strong: ["Still going after the sequel.", "Training montage never ended."],
    elite: ["Outlasted the heat death of the universe. Twice.", "Tired is a myth."],
  },
  luck: {
    abysmal: ["Black cats cross the street to avoid this one.", "Wins nothing. Not even ties."],
    weak: ["Always picks the slow queue.", "Fortune cookies come out empty."],
    strong: ["Lands on their feet. Every time.", "The dice seem suspiciously friendly."],
    elite: ["Plot armour is doing ALL the heavy lifting.", "The universe owes this one a favour."],
  },
};

/** Any stat, by band. Also the fallback for stat lines already used in this sequence. */
export const STAT_FALLBACKS: Record<StatBandKey, string[]> = {
  abysmal: ["That number is a cry for help.", "We'll work with it. Somehow."],
  weak: ["Room for growth. A lot of room.", "Character development pending."],
  average: [
    "Perfectly, aggressively average.",
    "Solid middle of the road.",
    "Not bad. Not legendary. Respectable.",
    "The definition of 'it'll do'.",
  ],
  strong: ["Now we're talking.", "That's a number to brag about."],
  elite: ["Okay, that's just showing off.", "Somebody check the wheel. That's absurd."],
};

/** `{label}` is replaced with the trait's display name. */
export const TRAIT_REACTIONS: Partial<Record<TraitWheel, Partial<Record<TierKey, string[]>>>> = {
  power: { legendary: ["{label}? Hold up… this build is actually illegal."] },
  ability: { legendary: ["{label} on top of everything else? Unfair."] },
  weapon: {
    common: ["{label}. Bold choice. Brave, even."],
    legendary: ["{label}. The armoury called; they want it back."],
  },
  companion: {
    common: ["{label}. Loyal, at least."],
    legendary: ["{label} as a sidekick? The sidekick is the main character now."],
  },
};

export const TRAIT_FALLBACKS: Record<TierKey, string[]> = {
  common: [
    "{label}. Classic, if a little basic.",
    "{label}. It gets the job done.",
    "{label}. Humble beginnings.",
  ],
  uncommon: [
    "{label}. Ooh, a little spicy.",
    "{label}. Not bad at all.",
    "{label}. Someone's been lucky.",
  ],
  rare: [
    "{label}! Now that's a find.",
    "{label}. Rare drop, big energy.",
    "{label}. Collectors are jealous.",
  ],
  legendary: [
    "Hold up… this build is actually illegal.",
    "{label}. LEGENDARY. Everyone stay calm.",
    "{label}. The wheel has chosen violence.",
  ],
};

export const ALIGNMENT_REACTIONS: Record<"hero" | "villain" | "antihero", string[]> = {
  hero: ["The city might actually survive this one.", "Cape optional. Courage mandatory."],
  villain: [
    "BRO IS GONNA COOK US IF HE ENTERS HIS VILLAIN ARC.",
    "Evil laugh: rehearsed and ready.",
  ],
  antihero: [
    "Saves the world at 5 PM. Becomes the problem at 5:01 PM.",
    "Morally grey, emotionally unavailable, dangerously competent.",
  ],
};

/** Narrative shown with each Antihero option (from the approved brief). */
export const ANTIHERO_NARRATIVES: Record<"save" | "destroy", { title: string; text: string }> = {
  save: {
    title: "Save Mankind",
    text: "You could save humanity. The question is whether it's worth saving.",
  },
  destroy: {
    title: "Destroy Mankind",
    text: "The world made you a monster. No more rules. No more mercy. If humanity is the problem, you're going to become its final answer.",
  },
};

/** Shown after the choice is recorded. */
export const PATH_REACTIONS: Record<"save" | "destroy", string> = {
  save: "Humanity's unlikely protector. They'll never say thank you.",
  destroy: "Humanity had a good run. Mostly.",
};
