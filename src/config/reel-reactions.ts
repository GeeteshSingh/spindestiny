/**
 * Combination reactions for reels (Phase 12, ADR-031): the hook at the start and the
 * verdict on the closing card. Per-reveal captions reuse the live roulette catalogue
 * (`src/config/reactions.ts`).
 *
 * Presentation only: reactions never affect generation, score, rarity or ranking.
 * Every line is original to this project. Keep them about the fictional character;
 * never about real people or groups; no franchise names or other creators' catchphrases.
 *
 * Placeholders: {name}, {power}, {ability}, {weapon}, {companion}, {score}, {rarity}.
 */

export const REEL_REACTION_THRESHOLDS = {
  /** Sum of the six stats (6–600; a typical character is around 290). */
  weakTotal: 180,
  strongTotal: 390,
  /** A single stat. */
  lowStat: 10,
  highStat: 86,
  /** Largest minus smallest stat. */
  balancedSpread: 20,
  /** Templates used by this many most recent reels are skipped while alternatives exist. */
  cooldownReels: 20,
} as const;

export type ReelReactionThresholds = typeof REEL_REACTION_THRESHOLDS;

export type ReactionCategory =
  | "extremely_weak"
  | "very_low_luck"
  | "high_strength"
  | "extremely_fast"
  | "overpowered"
  | "legendary_pet_weak_stats"
  | "strong_stats_terrible_weapon"
  | "contradictory"
  | "balanced"
  | "alignment";

export type ReactionTemplate = { id: string; text: string };

export type ReelReactionRule = {
  id: string;
  category: ReactionCategory;
  /** Higher wins. Ties break on id, so selection is deterministic. */
  priority: number;
  templates: ReactionTemplate[];
};

/** Triggers live in `src/lib/reels/reactions.ts` (keyed by rule id) so this file stays data. */
export const REEL_REACTION_RULES: ReelReactionRule[] = [
  {
    id: "overpowered",
    category: "overpowered",
    priority: 100,
    templates: [
      { id: "overpowered:0", text: "{score} points. Somebody nerf {name} immediately." },
      { id: "overpowered:1", text: "{rarity}. The wheel just created a final boss." },
      { id: "overpowered:2", text: "This build should come with a warning label." },
    ],
  },
  {
    id: "legendary_pet_weak_stats",
    category: "legendary_pet_weak_stats",
    priority: 95,
    templates: [
      { id: "pet-carry:0", text: "{companion} is doing all the work here. Honestly." },
      { id: "pet-carry:1", text: "The sidekick got the stats. {name} got the snacks." },
    ],
  },
  {
    id: "strong_stats_terrible_weapon",
    category: "strong_stats_terrible_weapon",
    priority: 90,
    templates: [
      { id: "bad-weapon:0", text: "Built like a tank. Armed with {weapon}." },
      { id: "bad-weapon:1", text: "All that power and the wheel said: {weapon}." },
    ],
  },
  {
    id: "extremely_weak",
    category: "extremely_weak",
    priority: 85,
    templates: [
      { id: "weak:0", text: "{name} is the reason heroes need a support group." },
      { id: "weak:1", text: "Score: {score}. The wheel was not feeling generous." },
      { id: "weak:2", text: "Main character energy. Side character stats." },
    ],
  },
  {
    id: "glass_cannon",
    category: "contradictory",
    priority: 80,
    templates: [
      { id: "glass-cannon:0", text: "Hits like a truck. Breaks like a teacup." },
      { id: "glass-cannon:1", text: "Strongest punch in town, weakest chin in town." },
    ],
  },
  {
    id: "genius_unlucky",
    category: "contradictory",
    priority: 78,
    templates: [
      { id: "genius-unlucky:0", text: "Genius-level plans. Zero luck to pull them off." },
      { id: "genius-unlucky:1", text: "Knows exactly what will go wrong. It still goes wrong." },
    ],
  },
  {
    id: "sprinter",
    category: "contradictory",
    priority: 76,
    templates: [
      { id: "sprinter:0", text: "Fastest start in history. Needs a nap by the finish." },
      { id: "sprinter:1", text: "Zero to top speed instantly. Top speed to nap instantly." },
    ],
  },
  {
    id: "extremely_fast",
    category: "extremely_fast",
    priority: 70,
    templates: [
      { id: "fast:0", text: "Speed {speed}. {name} finished this video already." },
      { id: "fast:1", text: "Too fast for the camera. We barely caught that." },
    ],
  },
  {
    id: "high_strength",
    category: "high_strength",
    priority: 65,
    templates: [
      { id: "strong:0", text: "Strength {strength}. Doors are now optional." },
      { id: "strong:1", text: "{name} doesn't lift weights. Weights lift nervously." },
    ],
  },
  {
    id: "very_low_luck",
    category: "very_low_luck",
    priority: 60,
    templates: [
      { id: "unlucky:0", text: "Luck {luck}. Even the wheel feels bad about this one." },
      { id: "unlucky:1", text: "If something can go wrong, it already did." },
    ],
  },
  {
    id: "balanced",
    category: "balanced",
    priority: 55,
    templates: [
      { id: "balanced:0", text: "Weirdly balanced. Suspiciously reasonable." },
      { id: "balanced:1", text: "No weaknesses, no strengths. Just vibes." },
    ],
  },
  {
    id: "antihero_destroy",
    category: "alignment",
    priority: 50,
    templates: [
      { id: "destroy:0", text: "Chose to destroy mankind. We had a good run." },
      { id: "destroy:1", text: "Antihero. Picked chaos. No refunds." },
    ],
  },
  {
    id: "antihero_save",
    category: "alignment",
    priority: 50,
    templates: [
      { id: "save:0", text: "Could have ended the world. Saved it instead. Grudgingly." },
      { id: "save:1", text: "Antihero with a soft spot. Don't tell anyone." },
    ],
  },
  {
    id: "villain",
    category: "alignment",
    priority: 40,
    templates: [
      { id: "villain:0", text: "Villain confirmed. The city should be worried." },
      { id: "villain:1", text: "{name} has a lair, a plan and a cape. Evil cape." },
    ],
  },
  {
    id: "hero",
    category: "alignment",
    priority: 40,
    templates: [
      { id: "hero:0", text: "Hero confirmed. The city can sleep tonight. Probably." },
      { id: "hero:1", text: "{name} reporting for duty. With {power}." },
    ],
  },
];

/** Opening lines. Never reveal a result: the hook plays before any wheel stops. */
export const REEL_HOOKS: ReactionTemplate[] = [
  { id: "hook:0", text: "11 wheels. 1 character. No rerolls." },
  { id: "hook:1", text: "The wheel decides everything. Let's see who we get." },
  { id: "hook:2", text: "Every spin is final. Here we go." },
  { id: "hook:3", text: "Spinning a brand-new character. Pray for luck." },
];

/** Verdict when no rule matches. */
export const REEL_VERDICT_FALLBACKS: ReactionTemplate[] = [
  { id: "verdict:0", text: "{name}: {score} points, {rarity}. The wheel has spoken." },
  { id: "verdict:1", text: "Not the strongest. Not the weakest. Totally {name}." },
];

/** Closing call to action. */
export const REEL_CLOSING = "Spin your own destiny";
