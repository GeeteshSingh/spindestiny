# SpinDestiny — Product Specification

> Status: Phase 0 stub. See `instructions.md` for the full original specification.

## Overview

SpinDestiny is a free hero/villain character generator. Users spin multiple wheels to generate a fictional character with randomized stats, powers, weapons, pets, and rarity. Results are animated, shareable via a public URL, and ranked on public leaderboards.

## Business model (MVP)

- Free character generation
- Advertising (disabled by default, requires publisher approval)
- Optional voluntary UPI donations (disabled until operator configures verified UPI ID)
- No paid random outcomes, subscriptions, or cash prizes

## User journeys

1. Discover the website via search or shared character link
2. Start a free character-generation session
3. Spin each attribute wheel (strength, speed, intelligence, durability, stamina, luck, power, weapon, pet, alignment, rarity)
4. Watch the animated reveal
5. View the final character card
6. Share via public URL or native share sheet
7. View all-character, hero, and villain leaderboards
8. Optionally donate via UPI
9. Manage privacy/cookie preferences
10. Contact the operator or request data deletion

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

- Automated spin-to-reel video generation (Phase 12+)
- Instagram publishing (Phase 13+)
- User accounts for visitors
