import { parseGameRules } from "./rules-schema";

/**
 * Game rules version 1, approved 2026-10-10. Source of truth: docs/GAME_RULES.md.
 *
 * Changing any weight, range, bonus, tier, option id or threshold changes the
 * rules hash and requires a new rules version (and an approved season decision).
 * Labels are display-only and can change without a new version.
 *
 * Validated at import time: an invalid config fails to load.
 */
export const rulesV1 = parseGameRules({
  version: 1,
  stats: ["strength", "speed", "intelligence", "durability", "stamina", "luck"],
  statBands: [
    { id: "feeble", label: "Feeble", min: 1, max: 20, weight: 1500 },
    { id: "ordinary", label: "Ordinary", min: 21, max: 40, weight: 2500 },
    { id: "capable", label: "Capable", min: 41, max: 60, weight: 3000 },
    { id: "strong", label: "Strong", min: 61, max: 80, weight: 2000 },
    { id: "exceptional", label: "Exceptional", min: 81, max: 95, weight: 800 },
    { id: "mythic", label: "Mythic", min: 96, max: 100, weight: 200 },
  ],
  alignments: [
    { id: "hero", label: "Hero", weight: 5000 },
    { id: "villain", label: "Villain", weight: 5000 },
  ],
  tiers: [
    { id: "common", label: "Common", bonus: 0 },
    { id: "uncommon", label: "Uncommon", bonus: 4 },
    { id: "rare", label: "Rare", bonus: 10 },
    { id: "legendary", label: "Legendary", bonus: 20 },
  ],
  traitWheels: [
    {
      id: "power",
      label: "Primary power",
      options: [
        { id: "ember-touch", label: "Ember touch", tier: "common", weight: 1000 },
        { id: "frost-breath", label: "Frost breath", tier: "common", weight: 1000 },
        { id: "stone-skin", label: "Stone skin", tier: "common", weight: 1000 },
        { id: "wind-step", label: "Wind step", tier: "common", weight: 1000 },
        { id: "spark-fingers", label: "Spark fingers", tier: "common", weight: 1000 },
        { id: "shadow-blend", label: "Shadow blend", tier: "common", weight: 1000 },
        { id: "tidecalling", label: "Tidecalling", tier: "uncommon", weight: 900 },
        { id: "iron-will", label: "Iron will", tier: "uncommon", weight: 900 },
        { id: "echo-strike", label: "Echo strike", tier: "uncommon", weight: 900 },
        { id: "stormcall", label: "Stormcall", tier: "rare", weight: 550 },
        { id: "gravity-bend", label: "Gravity bend", tier: "rare", weight: 550 },
        { id: "time-stutter", label: "Time stutter", tier: "legendary", weight: 200 },
      ],
    },
    {
      id: "ability",
      label: "Secondary ability",
      options: [
        { id: "night-sight", label: "Night sight", tier: "common", weight: 1000 },
        { id: "quick-healing", label: "Quick healing", tier: "common", weight: 1000 },
        { id: "wall-climb", label: "Wall climb", tier: "common", weight: 1000 },
        { id: "beast-speech", label: "Beast speech", tier: "common", weight: 1000 },
        { id: "keen-hearing", label: "Keen hearing", tier: "common", weight: 1000 },
        { id: "danger-sense", label: "Danger sense", tier: "common", weight: 1000 },
        { id: "lantern-sight", label: "Lantern sight", tier: "uncommon", weight: 900 },
        { id: "phase-step", label: "Phase step", tier: "uncommon", weight: 900 },
        { id: "mind-shield", label: "Mind shield", tier: "uncommon", weight: 900 },
        { id: "duplicate", label: "Duplicate", tier: "rare", weight: 550 },
        { id: "sun-tether", label: "Sun tether", tier: "rare", weight: 550 },
        { id: "second-life", label: "Second life", tier: "legendary", weight: 200 },
      ],
    },
    {
      id: "weapon",
      label: "Weapon",
      options: [
        { id: "rusty-dagger", label: "Rusty dagger", tier: "common", weight: 1000 },
        { id: "oak-staff", label: "Oak staff", tier: "common", weight: 1000 },
        { id: "chipped-axe", label: "Chipped axe", tier: "common", weight: 1000 },
        { id: "slingshot", label: "Slingshot", tier: "common", weight: 1000 },
        { id: "iron-mace", label: "Iron mace", tier: "common", weight: 1000 },
        { id: "frying-pan", label: "Frying pan", tier: "common", weight: 1000 },
        { id: "tide-iron-glaive", label: "Tide-iron glaive", tier: "uncommon", weight: 900 },
        { id: "hunters-longbow", label: "Hunter's longbow", tier: "uncommon", weight: 900 },
        { id: "twin-sickles", label: "Twin sickles", tier: "uncommon", weight: 900 },
        { id: "starforged-blade", label: "Starforged blade", tier: "rare", weight: 550 },
        { id: "thunder-gauntlets", label: "Thunder gauntlets", tier: "rare", weight: 550 },
        {
          id: "crown-of-nine-edges",
          label: "Crown of Nine Edges",
          tier: "legendary",
          weight: 200,
        },
      ],
    },
    {
      id: "companion",
      label: "Companion",
      options: [
        { id: "grumpy-cat", label: "Grumpy cat", tier: "common", weight: 1000 },
        { id: "lantern-owl", label: "Lantern owl", tier: "common", weight: 1000 },
        { id: "stray-dog", label: "Stray dog", tier: "common", weight: 1000 },
        { id: "sewer-rat", label: "Sewer rat", tier: "common", weight: 1000 },
        { id: "pocket-frog", label: "Pocket frog", tier: "common", weight: 1000 },
        {
          id: "very-judgmental-moth",
          label: "Very judgmental moth",
          tier: "common",
          weight: 1000,
        },
        { id: "fire-salamander", label: "Fire salamander", tier: "uncommon", weight: 900 },
        { id: "armoured-tortoise", label: "Armoured tortoise", tier: "uncommon", weight: 900 },
        { id: "shadow-fox", label: "Shadow fox", tier: "uncommon", weight: 900 },
        { id: "storm-griffin", label: "Storm griffin", tier: "rare", weight: 550 },
        { id: "crystal-stag", label: "Crystal stag", tier: "rare", weight: 550 },
        { id: "infant-dragon", label: "Infant dragon", tier: "legendary", weight: 200 },
      ],
    },
  ],
  rarities: [
    { id: "common", label: "Common", minScore: 6, maxScore: 309 },
    { id: "uncommon", label: "Uncommon", minScore: 310, maxScore: 349 },
    { id: "rare", label: "Rare", minScore: 350, maxScore: 399 },
    { id: "epic", label: "Epic", minScore: 400, maxScore: 439 },
    { id: "legendary", label: "Legendary", minScore: 440, maxScore: 680 },
  ],
});
