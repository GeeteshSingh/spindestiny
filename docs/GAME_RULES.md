# SpinDestiny — Game Rules, Versions 1 and 2

> **Status:** Approved by the project owner on 2026-10-10. Engine implemented in Phase 2
> (`src/lib/generation/`); not yet reachable by players (API and UI come in Phases 3–4).
> This document is the source of truth for rules version 1. The implementation must match
> it exactly, and tests assert that it does (`tests/unit/generation/`).
> Any change to a weight, range, bonus, threshold or formula requires a new rules
> version (see "Changing the rules").

## Summary

A character is decided entirely on the server, from 11 wheels, at the moment a
generation session starts. Spinning in the browser only reveals results that are
already fixed. The score is the sum of six stats plus bonuses from four trait
wheels. **Rarity is not rolled. It is derived from the final score**, so trait
rarity bonuses feed into rarity through the score.

## The wheels

| Wheel             | Kind  | Result                                                                                                   |
| ----------------- | ----- | -------------------------------------------------------------------------------------------------------- |
| Alignment         | trait | v1: Hero or Villain, 50% each. v2: Hero 40%, Villain 40%, Antihero 20% (see below). Never affects score. |
| Strength          | stat  | Integer 1–100                                                                                            |
| Speed             | stat  | Integer 1–100                                                                                            |
| Intelligence      | stat  | Integer 1–100                                                                                            |
| Durability        | stat  | Integer 1–100                                                                                            |
| Stamina           | stat  | Integer 1–100                                                                                            |
| Luck              | stat  | Integer 1–100                                                                                            |
| Primary power     | trait | One of 12 options in four tiers                                                                          |
| Secondary ability | trait | One of 12 options in four tiers                                                                          |
| Weapon            | trait | One of 12 options in four tiers                                                                          |
| Companion         | trait | One of 12 options in four tiers                                                                          |

Not wheels:

- **Name:** generated server-side from curated original word lists (lists to be approved
  before implementation). It never affects score or rank. Players cannot enter text.
- **Rarity:** derived from the score (below).

## Stat wheels

All six stat wheels use the same bands. Selection is two-stage: pick a band by
weight, then pick an integer uniformly within the band. On the wheel, each band's
segment is drawn proportional to its weight.

| Band        | Values | Weight (of 10,000) | Band chance | Chance of each value |
| ----------- | ------ | ------------------ | ----------- | -------------------- |
| Feeble      | 1–20   | 1,500              | 15%         | 0.75%                |
| Ordinary    | 21–40  | 2,500              | 25%         | 1.25%                |
| Capable     | 41–60  | 3,000              | 30%         | 1.5%                 |
| Strong      | 61–80  | 2,000              | 20%         | 1.0%                 |
| Exceptional | 81–95  | 800                | 8%          | 0.5333…%             |
| Mythic      | 96–100 | 200                | 2%          | 0.4%                 |

Bands are contiguous, do not overlap, and cover exactly 1–100. Mean stat value: 47.45.

## Trait wheels

Each trait wheel has 12 options in four tiers. Weights are per option.

| Tier      | Options | Weight each | Tier chance | Score bonus |
| --------- | ------- | ----------- | ----------- | ----------- |
| Common    | 6       | 1,000       | 60%         | 0           |
| Uncommon  | 3       | 900         | 27%         | +4          |
| Rare      | 2       | 550         | 11%         | +10         |
| Legendary | 1       | 200         | 2%          | +20         |

| Wheel     | Common                                                                           | Uncommon                                         | Rare                                | Legendary           |
| --------- | -------------------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------- | ------------------- |
| Power     | Ember touch, Frost breath, Stone skin, Wind step, Spark fingers, Shadow blend    | Tidecalling, Iron will, Echo strike              | Stormcall, Gravity bend             | Time stutter        |
| Ability   | Night sight, Quick healing, Wall climb, Beast speech, Keen hearing, Danger sense | Lantern sight, Phase step, Mind shield           | Duplicate, Sun tether               | Second life         |
| Weapon    | Rusty dagger, Oak staff, Chipped axe, Slingshot, Iron mace, Frying pan           | Tide-iron glaive, Hunter's longbow, Twin sickles | Starforged blade, Thunder gauntlets | Crown of Nine Edges |
| Companion | Grumpy cat, Lantern owl, Stray dog, Sewer rat, Pocket frog, Very judgmental moth | Fire salamander, Armoured tortoise, Shadow fox   | Storm griffin, Crystal stag         | Infant dragon       |

Heroes and villains draw from the same lists. Option names were written for this project; they are not legally cleared until the pre-launch trademark/franchise search in `LAUNCH_CHECKLIST.md` is complete.

## Score

```
statTotal  = strength + speed + intelligence + durability + stamina + luck   (6–600)
traitBonus = bonus(power) + bonus(ability) + bonus(weapon) + bonus(companion) (0–80)
score      = statTotal + traitBonus                                           (6–680)
```

All values are integers. The score is computed by the server when the character is
generated and stored with it. Mean score: 295.02. Alignment never affects the score.

## Rarity (derived from score)

| Rarity    | Score range (inclusive) | Exact probability |
| --------- | ----------------------- | ----------------- |
| Common    | 6–309                   | 59.5464%          |
| Uncommon  | 310–349                 | 21.7952%          |
| Rare      | 350–399                 | 14.3156%          |
| Epic      | 400–439                 | 3.5024%           |
| Legendary | 440–680                 | 0.8405%           |

Ranges are contiguous and cover every possible score. Boundary scores belong to the
higher tier when they equal its lower bound: 309 is Common and 310 is Uncommon;
349 Uncommon, 350 Rare; 399 Rare, 400 Epic; 439 Epic, 440 Legendary.

Probabilities were computed exactly by convolving the integer weight distributions
(6 stat wheels × 4 trait wheels) and independently confirmed by a 400,000-character
simulation (Common 59.58%, Uncommon 21.80%, Rare 14.24%, Epic 3.52%, Legendary 0.87%;
within sampling error). The Phase 2 test suite recomputes the exact values from the
config and fails if they drift from this table.

Probability of landing exactly on each boundary score:

| Score | P(score = x) | Score | P(score = x) |
| ----- | ------------ | ----- | ------------ |
| 309   | 0.62952%     | 310   | 0.62700%     |
| 349   | 0.43964%     | 350   | 0.43343%     |
| 399   | 0.15565%     | 400   | 0.15139%     |
| 439   | 0.04047%     | 440   | 0.03887%     |

## Worked example (illustrative values, not a generated character)

Captain Ashveil the Unbending, Hero.

| Attribute    | Value            | Source           |
| ------------ | ---------------- | ---------------- |
| Strength     | 72               | Strong band      |
| Speed        | 58               | Capable band     |
| Intelligence | 34               | Ordinary band    |
| Durability   | 88               | Exceptional band |
| Stamina      | 63               | Strong band      |
| Luck         | 9                | Feeble band      |
| Power        | Stormcall        | Rare, +10        |
| Ability      | Night sight      | Common, +0       |
| Weapon       | Tide-iron glaive | Uncommon, +4     |
| Companion    | Lantern owl      | Common, +0       |

statTotal 324, traitBonus 14, **score 338 → Uncommon** (310–349). About 24.33% of
characters score 338 or more.

## Completion and publication

- The whole character is generated and stored when a session starts. Its results
  cannot change after that.
- A character is **completed** when all 11 wheels have been revealed (one at a time,
  or all remaining at once).
- **Only completed characters** are public: they get a public page and are eligible
  for leaderboards. Unfinished, abandoned and expired sessions never appear publicly
  and are never auto-published.
- An unfinished session can be resumed by the same visitor for **7 days** after it
  starts. It shows the same predetermined results. After that it expires and can no
  longer be resumed or completed.
- Data from abandoned (expired, unfinished) sessions is deleted **30 days after
  expiry**, subject to the final privacy implementation and any applicable retention
  requirements.
- Characters hidden by moderation are excluded from leaderboards.

## Leaderboard order

For the combined, hero and villain boards alike:

1. `score` descending
2. `createdAt` ascending: the time the character was generated, at session start
3. `id` ascending

The order is total and deterministic. Boards only include completed, non-hidden
characters from the current season.

Accepted consequence (owner decision, 2026-10-10): because ties are broken by
generation time, not completion time, a character finished later can appear above
an already-listed character with the same score if it was generated earlier. Its
position is still fixed and reproducible.

## Randomness

- Production uses `crypto.randomInt` from `node:crypto` (CSPRNG, unbiased).
- Weighted selection draws an integer in `[0, 10000)` and walks cumulative weights.
- Within a band, the value is `randomInt(min, max + 1)`.
- The generator takes the random source as a parameter, so tests can inject a seeded
  source. Seeded sources are never used in production.

## Rules version 2 (approved 2026-10-10, ADR-026)

Version 2 is used for every session started after it was deployed. It is identical to
version 1 except the **alignment** wheel:

| Alignment | Weight (of 10,000) | Probability |
| --------- | ------------------ | ----------- |
| Hero      | 4,000              | 40%         |
| Villain   | 4,000              | 40%         |
| Antihero  | 2,000              | 20%         |

- Stat bands, trait pools, tiers, bonuses, the score formula and rarity thresholds are
  unchanged (copied from version 1 in code), so the score and rarity distributions are
  identical. Alignment still never affects the score.
- **Reveal order:** the six stats, the four trait wheels, then alignment last.
- **Antihero:** after the alignment is revealed, the player chooses **Save Mankind** or
  **Destroy Mankind**. The choice is permanent, completes the character, and never
  changes stats, score, rarity or rank. An Antihero that never chooses stays unfinished
  and is never published.
- **Leaderboards:** Antiheroes appear on the all-characters board only.
- **Season:** version 2 stays in **season 1**. This is an explicit, owner-approved
  exception (2026-10-10, Option A) to the clause below, because the change affects only
  the alignment odds, not scoring or the all-characters ranking.
- Version 1 characters and sessions are unchanged: they keep `rulesVersion` 1, their
  hash, their results and their ranks; sessions started under version 1 finish under it.

## Changing the rules

- Every character stores `rulesVersion` and a SHA-256 hash of the rules config's
  scoring-relevant fields (option ids, tiers, weights, bands, bonuses, thresholds).
  Characters store option **ids**, not display labels, so relabelling an option does
  not change the hash or any stored character.
- Cosmetic changes (option display names, descriptions, artwork) that do not alter
  any weight, range, bonus, threshold or formula keep the same rules version and
  leaderboard.
- Any change that alters scoring, odds or ranking fairness must first be proposed
  with either a new season or a separate leaderboard, and approved before it is
  implemented. Existing characters are never rescored.
