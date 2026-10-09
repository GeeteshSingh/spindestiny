# SpinDestiny — Implementation Plan

> Source of truth for phase sequencing and scope. See PHASE_GATES.md for acceptance criteria.

## Phase sequence

| Phase | Description                            | Key deliverables                                                      |
| ----- | -------------------------------------- | --------------------------------------------------------------------- |
| 0     | Bootstrap                              | Scaffold, tooling, Docker, Prisma baseline, health endpoint, docs, CI |
| 1     | Design system + all routes             | Design tokens, reusable components, all page routes                   |
| 2     | Generation engine                      | Character model, randomization, scoring, rarity, Prisma schema        |
| 3     | Generation API + sessions              | Idempotent spin API, session management, rate limiting                |
| 4     | Wheel UI + animations                  | Spin flow, animated reveals, character card, keyboard nav             |
| 5     | Leaderboards + sharing                 | Public character pages, OG meta, leaderboard views, pagination        |
| 6     | Admin                                  | Admin auth, dashboard, moderation, audit log                          |
| 7     | Privacy + legal + UPI                  | Cookie consent, legal pages, contact form, donation section           |
| 8     | Security + accessibility + performance | Headers, CSP, a11y audit, Lighthouse, rate limiting                   |
| 9     | Advertising adapter                    | Disabled-by-default ad slots, consent gating                          |
| 10    | Test suite + production build          | Full Vitest + Playwright suite, build verification                    |
| 11    | Deployment + docs                      | Vercel config, deployment guide, operations runbook, launch checklist |

## Deferred (post-launch)

- Phase 12: Spin-to-reel event recording + reaction engine + video rendering
- Phase 13: Instagram publishing
- Phase 14: Admin video queue
- Phase 15: E2E automation testing for reel pipeline

## Architecture reference

See `docs/ARCHITECTURE.md`.
