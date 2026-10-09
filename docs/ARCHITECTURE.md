# SpinDestiny — Architecture

> Status: Phase 0 stub. Updated per phase as implementation progresses.

## Stack

| Layer | Technology | Notes |
|---|---|---|
| Framework | Next.js 15 (App Router) | SSR + route handlers |
| Language | TypeScript 5, strict mode | |
| Styling | Tailwind CSS 4 | CSS-based config |
| Database | PostgreSQL 16 | Managed in production |
| ORM | Prisma 7 | Migrations + typed queries |
| Auth | NextAuth v5 (Auth.js) | Admin only in MVP |
| Validation | Zod 4 | Server + shared schemas |
| Testing | Vitest + Playwright | Unit + E2E |
| CI | GitHub Actions | lint → typecheck → test → build |
| Hosting | Vercel | Default deployment target |

## Key Architectural Decisions

See `docs/DECISIONS.md` for the full decision log.

### Server-authoritative generation
All random outcomes use `crypto.getRandomValues()` server-side. Clients receive pre-computed results and animate them. Client-submitted stat values are rejected.

### Idempotent sessions
Each spin flow uses a `sessionToken` (UUID) in a signed HttpOnly cookie. Duplicate generation requests for an already-committed session return the existing character.

### Domain layer separation
Business logic in `src/lib/` is independent of Next.js HTTP handlers. Services are testable in isolation and consumable by future reel-rendering services.

### Generation event log
Structured `SpinEvent` records are written for every generation. This is the documented interface for future video rendering (Phase 12+) — no reaction engine or video queue is built in the initial launch.

### Admin auth
Admin routes under `/admin` require a server-side NextAuth session with `role: ADMIN`. No visitor accounts in MVP.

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
