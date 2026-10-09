# SpinDestiny — Product Specification

> Status: updated 2026-10-10 with the approved rules version 1. See `instructions.md` for the original specification and `docs/GAME_RULES.md` for the exact rules.

## Overview

SpinDestiny is a free hero/villain character generator. Users spin 11 wheels to reveal a fictional character with randomized alignment, stats, power, ability, weapon and companion. Rarity is derived from the final score, not spun. Results are animated, shareable via a public URL, and ranked on public leaderboards.

## Business model (MVP)

- Free character generation
- Advertising (disabled by default, requires publisher approval)
- Optional voluntary UPI donations (disabled until operator configures verified UPI ID)
- No paid random outcomes, subscriptions, or cash prizes

## User journeys

1. Discover the website via search or shared character link
2. Start a free character-generation session
3. Spin each of the 11 wheels (alignment; strength, speed, intelligence, durability, stamina, luck; primary power, secondary ability, weapon, companion), one at a time or all remaining at once. A visitor can leave and resume an unfinished session.
4. Watch the animated reveal
5. View the final character card
6. Share via public URL or native share sheet
7. View all-character, hero, and villain leaderboards
8. Optionally donate via UPI
9. Manage privacy/cookie preferences
10. Contact the operator or request data deletion

## Game rules (version 1, approved 2026-10-10)

Full tables, probabilities and boundary cases: `docs/GAME_RULES.md`.

- **Server decides everything.** The complete character is generated with a cryptographically secure random source when the session starts. Spinning only reveals stored results. The browser never submits scores, attributes or rarity, and the server ignores any it sends.
- **Stats:** six integer stats, 1–100, from weighted bands (Feeble 15%, Ordinary 25%, Capable 30%, Strong 20%, Exceptional 8%, Mythic 2%).
- **Traits:** power, ability, weapon and companion each pick one of 12 original options in four tiers: Common 60% (+0), Uncommon 27% (+4), Rare 11% (+10), Legendary 2% (+20).
- **Score** = sum of the six stats + the four trait tier bonuses. Range 6–680.
- **Rarity is derived from the final score, not independently rolled.** Trait rarity bonuses contribute to the score and therefore to rarity: Common 6–309, Uncommon 310–349, Rare 350–399, Epic 400–439, Legendary 440–680.
- **Alignment** (hero or villain, 50/50) decides which side's leaderboard a character joins. It does not affect score.
- **Publication:** only completed characters (all 11 wheels revealed) get a public page and appear on leaderboards. Unfinished, abandoned and expired sessions are never published. Moderated characters are hidden.
- **Resuming:** an unfinished session can be resumed by the same visitor for 7 days. Abandoned session data is deleted 30 days after expiry, subject to the final privacy implementation.
- **Leaderboard order:** score descending, then `createdAt` (generation time) ascending, then id ascending. Deterministic for all three boards.
- **Abuse protection:** one open session per visitor; configurable rate limits on starting sessions (per IP) and revealing wheels (per session); idempotency so retries and double clicks never create a second character. Re-rolling by abandoning sessions can be reduced but not prevented; this residual risk is accepted for the free MVP.
- **Names:** generated from original word lists (`docs/NAME_LISTS.md`); never affect score or rank.
- **Rule changes:** cosmetic changes keep the same leaderboard. Any change that affects scoring or ranking fairness must be proposed with a new season or separate leaderboard and approved before implementation. Existing characters are never rescored.
- **No paid advantage:** donations and ads never affect generation, score, rarity or rank.

## Routes

| Route                    | Description                            |
| ------------------------ | -------------------------------------- |
| `/`                      | Landing page                           |
| `/spin`                  | Character generation experience        |
| `/characters/[id]`       | Public character detail and share page |
| `/leaderboards`          | All-character leaderboard              |
| `/leaderboards/heroes`   | Hero leaderboard                       |
| `/leaderboards/villains` | Villain leaderboard                    |
| `/how-it-works`          | Transparent explanation of the game    |
| `/about`                 | Business and product information       |
| `/contact`               | Support contact                        |
| `/privacy-policy`        | Privacy policy                         |
| `/terms`                 | Terms and conditions                   |
| `/cookie-policy`         | Cookie policy                          |
| `/refund-policy`         | Donation/refund policy                 |
| `/accessibility`         | Accessibility statement                |
| `/admin`                 | Admin dashboard (auth required)        |

## Deferred features

- Visual redesign: deferred until all planned product functionality, including the reel workflow, is complete (owner decision, 2026-10-10). Brief: `final_instructions.md`.

- Automated spin-to-reel video generation (Phase 12+)
- Instagram publishing (Phase 13+)
- User accounts for visitors
