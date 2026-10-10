# SpinDestiny — Architecture

> Status: updated in Phase 2. The generation engine and database schema are implemented. Sections describing sessions, admin, ads and donations are the **planned** design; they are not implemented yet.

## Generation engine (Phase 2)

`src/lib/generation/` is pure, server-only TypeScript with no HTTP or database access:

- `rules-schema.ts`: Zod schema and types for a rules config; validates every structural rule.
- `rules-v1.ts`: approved rules version 1, validated and deep-frozen at import.
- `random.ts`: `RandomSource` interface; `cryptoRandom` uses `crypto.randomInt`. ESLint bans `Math.random` in `src/`.
- `select.ts`: weighted picks, two-stage stat rolls, trait picks.
- `scoring.ts`: `scoreCharacter`, `rarityForScore` (rarity derived from score).
- `rules-hash.ts`: SHA-256 of scoring-relevant fields only.
- `names.ts`: approved name lists, validation, `generateName`.
- `generate.ts`: `generateCharacter(rules, rng)`.

`src/lib/leaderboard/order.ts` holds the approved comparator (score DESC, createdAt ASC, id ASC).

## API and sessions (Phase 3)

Route files under `src/app/api/` are thin; behaviour lives in testable modules with injected dependencies (database, config, rate-limit store, clock, random source):

- `src/lib/api/handlers.ts`: request validation (strict Zod), CSRF origin check, cookies, error mapping, production wiring (`getApi`).
- `src/lib/sessions/service.ts`: start/resume/replay, reveal and complete under a row lock, lazy expiry, retention cleanup.
- `src/lib/sessions/view.ts`, `src/lib/characters/public-view.ts`: what clients may see (revealed results only; public character fields only).
- `src/lib/sessions/crypto.ts`: public ids, HMAC session tokens, hashes.
- `src/lib/rate-limit/`: fixed-window distinct-member limiter; in-memory and Upstash REST stores.
- `src/lib/leaderboard/query.ts`, `cursor.ts`: keyset pagination per ADR-021.
- `src/lib/server/config.ts`: validated server configuration.

Endpoints: `docs/API.md`. Decisions: ADR-023.

## Spin experience (Phase 4)

- `src/app/spin/page.tsx` (server): builds public wheel labels (`src/components/spin/presentation.ts`) and checks for the session cookie's presence.
- `src/components/spin/spin-experience.tsx` (client): layout, start/reveal-all actions, completed card, live region, focus management.
- `src/components/spin/use-spin-session.ts`: talks to the API, holds the in-memory idempotency key, de-duplicates calls.
- `src/components/spin/wheel-card.tsx`, `reel.tsx`, `share-button.tsx`: per-wheel states, reveal animation, sharing.
- `src/lib/client/`: API client, reducer, reel frames, share logic, card mapping (all unit-tested).

## Public pages (Phase 5)

- `src/lib/server/public-data.ts`: request-scoped (React `cache`) access for server components: public character, ranks, leaderboard pages, public origin. Calls the same functions as the API.
- `src/lib/characters/public-query.ts`: `findPublicCharacter`, the single visibility rule (completed and not hidden) behind `GET /api/characters/{id}`, the character page and its OG image.
- `src/app/characters/[id]/`: `layout.tsx` (404 before streaming), `page.tsx` (card, date, ranks, share, metadata), `loading.tsx`, `opengraph-image.tsx`.
- `src/app/leaderboards/leaderboard-view.tsx` + `src/components/leaderboard/`: board pages with cursor pagination, empty/error/end states; home featured top 3.

Decisions: ADR-025.

Decisions: ADR-024.

## Frontend structure (Phase 1)

- `src/app/globals.css`: design tokens (`@theme`) and the `prose-destiny` utility for long-form pages.
- `src/config/site.ts`: site name, primary and footer navigation. Unit tests check every link maps to a page file.
- `src/config/wheels.ts`: presentation list of the attribute wheels. Not the generation config; ranges and odds belong to the versioned generation config in a later phase.
- `src/components/ui/`: `Button`/`ButtonLink`, `Container`, `Notice` (info / unavailable / sample), `PageHeader`, badges, the decorative `DestinyWheel`.
- `src/components/layout/`: `SiteHeader` (only client component; mobile menu disclosure), `SiteFooter`, `DocumentPage` for policy pages.
- `src/components/character/`: `CharacterCard`, `StatBar`, placeholder `CharacterCrest` art.
- Routes: see `docs/IMPLEMENTATION_PLAN.md`. Unbuilt features render explicit "not available yet" notices (ADR-010).

## Stack

| Layer      | Technology                 | Notes                           |
| ---------- | -------------------------- | ------------------------------- |
| Framework  | Next.js 15 (App Router)    | SSR + route handlers            |
| Language   | TypeScript 5, strict mode  |                                 |
| Styling    | Tailwind CSS 4             | CSS-based config                |
| Database   | PostgreSQL 16              | Managed in production           |
| ORM        | Prisma 7                   | Migrations + typed queries      |
| Auth       | First-party admin sessions | Admin only in MVP (ADR-027)     |
| Validation | Zod 4                      | Server + shared schemas         |
| Testing    | Vitest + Playwright + axe  | Unit + E2E + accessibility      |
| CI         | GitHub Actions             | lint → typecheck → test → build |
| Hosting    | Vercel                     | Default deployment target       |

## Key Architectural Decisions

See `docs/DECISIONS.md` for the full decision log.

### Server-authoritative generation

All random outcomes use `crypto.randomInt` (`node:crypto`) server-side. The whole character is generated when a session starts; clients receive only revealed results and animate them. Client-submitted scores, attributes and rarity are rejected. Rules: `docs/GAME_RULES.md`.

### Idempotent sessions

(Planned, Phase 3.) Each session has a 256-bit random token in an HttpOnly cookie; the database stores only its SHA-256 hash. One session produces at most one character (unique constraint); duplicate requests return the existing one. Unfinished sessions are resumable for 7 days.

### Domain layer separation

Business logic in `src/lib/` is independent of Next.js HTTP handlers. Services are testable in isolation and consumable by future reel-rendering services.

### Generation event log

Phase 12 (ADR-031): `SpinEvent` is an insert-only, gap-free log of every server decision per session, written in the same transaction as the decision. Reels are built from a verified replay of this log (`src/lib/reels/events.ts`), never from a screen recording. Pipeline: admin request → frozen `ReelScript` (`src/lib/reels/script.ts`) → `ReelRender` job → worker (`scripts/reel-worker.ts`, Remotion, `remotion/`) → video store (`src/lib/reels/storage.ts`) → admin preview. The composition (`src/components/reel-video/reel-frame.tsx`) is a pure function of script and frame. The website's functions never import Remotion.

### Admin auth

Admin pages under `/admin` and admin APIs under `/api/admin` require a first-party admin session (ADR-027): a random token in the `sd_admin` cookie (HttpOnly, SameSite=Strict, Secure in production, 8 h), validated against its SHA-256 hash in `AdminSession` on every request. `src/middleware.ts` only redirects cookie-less visitors early. Passwords use Node's scrypt; 5 failed attempts lock an account for 15 minutes; sign-in is rate limited per IP and per email. Every admin mutation writes an `AuditEvent` in the same transaction; the table is insert-only (database trigger). Code: `src/lib/admin/`. No visitor accounts in MVP.

### Advertising adapter

`AdsProvider` component renders nothing until `NEXT_PUBLIC_ADS_ENABLED=true`. Non-essential scripts never load before consent.

### UPI donations

Server-read from `UPI_ID` / `UPI_RECIPIENT_NAME` env vars. Section hidden if either is absent.

## Directory Structure

```
src/
  app/           # Next.js App Router routes and API handlers
  components/    # Reusable React components
  lib/           # Domain logic (generation, db, auth, session, events)
  types/         # Shared TypeScript types
  styles/        # Global CSS
tests/
  unit/          # Vitest unit tests
  integration/   # Vitest integration tests (DB required)
  e2e/           # Playwright end-to-end tests
prisma/
  schema.prisma  # Database schema
  migrations/    # Versioned migrations
  seed.ts        # Admin seed script
docs/            # Project documentation
```
