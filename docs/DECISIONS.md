# SpinDestiny — Architecture Decision Log

> Decisions are recorded here as they are made. Each entry includes the context, options considered, the decision taken, and its rationale.

---

## ADR-001: Framework — Next.js 15 App Router

**Date:** Phase 0
**Status:** Accepted

**Context:** Need a full-stack TypeScript framework with SSR for SEO, route handlers for API, and a strong ecosystem.

**Decision:** Next.js 15 with App Router.

**Rationale:** Matches the specification. App Router enables server components (reduced client JS), route-collocated API handlers, and built-in image/font optimisation. Vercel is the default deployment target with native Next.js support.

---

## ADR-002: CSS Framework — Tailwind CSS 4

**Date:** Phase 0
**Status:** Accepted

**Context:** Need a utility-first CSS system with design token support.

**Decision:** Tailwind CSS 4 (CSS-based config via `@theme`, no `tailwind.config.ts`).

**Rationale:** Tailwind 4 is the current release. CSS-based configuration is cleaner for design tokens and dark mode. No runtime overhead.

---

## ADR-003: Database — PostgreSQL 16 + Prisma 7

**Date:** Phase 0
**Status:** Accepted

**Context:** Need a relational database with migrations, type safety, and indexed queries for leaderboards.

**Decision:** PostgreSQL 16 with Prisma 7 ORM.

**Rationale:** As specified. Prisma provides typed queries, versioned migrations, and a single source of truth for the schema. Both packages pinned to matching v7 for stability (Prisma CLI v8 is still RC).

---

## ADR-004: Testing — Vitest + Playwright

**Date:** Phase 0
**Status:** Accepted

**Context:** Need unit testing (fast, Node-based) and end-to-end testing.

**Decision:** Vitest for unit/integration tests; Playwright for E2E.

**Rationale:** Vitest is compatible with the ESM-first Next.js stack. No JSDOM boot cost for pure logic tests. Playwright is the industry standard for reliable cross-browser E2E.

---

## ADR-005: Production rate limiting — Upstash Redis (optional)

**Date:** Phase 0
**Status:** Accepted

**Context:** In-memory rate limiting doesn't survive across multiple server instances (Vercel serverless).

**Decision:** Use `@upstash/ratelimit` backed by Upstash Redis KV for production. Fall back to in-memory for local dev if env vars are absent.

**Rationale:** Upstash Redis is serverless-compatible, has a free tier suitable for MVP, and avoids the need to provision a Redis server.

---

## ADR-006: Deployment — Vercel + managed PostgreSQL

**Date:** Phase 0
**Status:** Accepted

**Context:** Need a hosting provider with native Next.js support and a managed database.

**Decision:** Vercel for hosting; a managed PostgreSQL from the Vercel Marketplace (e.g. Neon) or Supabase. (Vercel Postgres is no longer offered as a first-party product.)

**Rationale:** Zero-config Next.js deployment. Both Neon and Supabase support Prisma and are compatible with Vercel's connection pooling. The application is portable to other providers.

---

## ADR-007: `--turbopack` build flag

**Date:** Phase 0
**Status:** Decided — dev only

**Context:** `create-next-app` adds `--turbopack` to both `dev` and `build` scripts.

**Decision:** Keep `--turbopack` for `dev` (faster HMR), remove from `build` (Turbopack build is still experimental).

**Rationale:** Turbopack dev is stable in Next.js 15. Turbopack production builds remain experimental. Standard webpack build is more reliable for production.

---

## ADR-008: Single dark theme

**Date:** Phase 1 (2026-10-10)
**Status:** Accepted

**Context:** The art direction calls for midnight backgrounds with violet/cyan accents and gold reserved for rarity.

**Decision:** Ship one dark theme (`color-scheme: dark`). No light mode in the MVP. Tokens live in `src/app/globals.css` under `@theme`. Cyan marks heroes and numeric stat wheels, violet marks villains and trait wheels, gold is used only for rarity.

**Rationale:** A second theme doubles contrast verification for no product gain at this stage. Text tokens were chosen to meet WCAG AA on the night and surface colours; verified by axe and Lighthouse (see TEST_REPORT.md).

---

## ADR-009: Typography — Grenze + Atkinson Hyperlegible

**Date:** Phase 1 (2026-10-10)
**Status:** Accepted

**Decision:** Grenze (display) and Atkinson Hyperlegible (body), both SIL OFL 1.1, self-hosted at build time via `next/font/google` so no request goes to Google at runtime.

**Rationale:** Grenze gives a fantasy voice without the overused Cinzel/Trajan look; Atkinson Hyperlegible was designed for low-vision legibility, which suits the accessibility target.

---

## ADR-010: Honest scaffolding for unbuilt features

**Date:** Phase 1 (2026-10-10)
**Status:** Accepted

**Decision:** Routes whose functionality belongs to later phases render real explanatory content and an explicit "not available yet" notice instead of mock data. Spin buttons are rendered disabled. Leaderboards and featured characters show empty states. The only demonstration content is `/characters/demo`, labelled as a sample on the page, unscored, and `noindex`. `/characters/[id]` prerenders only `demo` (`dynamicParams = false`) so every other id is a true HTTP 404. This is replaced by database lookups in the leaderboards phase.

**Rationale:** The spec forbids fabricated results, rankings, testimonials or counts.

---

## ADR-011: Local database port and Compose compatibility

**Date:** Phase 1 (2026-10-10)
**Status:** Accepted

**Context:** Phase 0 bound the dev database to host port 5433 and the documented setup in practice depended on an unrelated, already-running Postgres container on that port. On the original dev machine only Compose v1.29.2 is installed (no v2 plugin).

**Decision:** `docker-compose.yml` binds `127.0.0.1:${SPINDESTINY_DB_PORT:-5434}`, with explicit container (`spindestiny-db`) and volume (`spindestiny_pgdata`) names. `scripts/db-up.sh` (`npm run db:up`) starts the same container with plain `docker run` when no Compose is available. `prisma/config.ts` loads `.env.local`/`.env` so Prisma CLI commands work from a fresh checkout; real environment variables take precedence.

**Rationale:** Both `docker-compose` v1.29.2 and `docker compose` v2 accept this file; v1.29.2 was verified to create and start the container. Binding to localhost avoids exposing the dev database on the network. A non-default port avoids clashing with a native Postgres on 5432 or other containers on 5433.

---

## ADR-012: Scoped Claude Code project permissions

**Date:** Phase 1 (2026-10-10)
**Status:** Accepted

**Context:** Phase 0 committed `.claude/settings.json` with blanket allows (`rm:*`, `curl:*`, `chmod:*`, `git:*`, `docker:*`, `npm:*`, `npx:*`, …). These apply to every developer who clones the repo and would let an agent delete files, push, fetch arbitrary URLs or run arbitrary packages without a prompt.

**Decision:** Allow only the read-only or project-scoped commands the workflow uses (`npm run`, `npm ci`, named `npx` tools, read-only `git` and `docker` inspection). Explicitly deny destructive operations (`rm -rf`, force push, hard reset, `git clean`, volume removal, `db:reset`) and reading real env files. Anything else still works but asks for confirmation. Personal overrides belong in the gitignored `.claude/settings.local.json`.
