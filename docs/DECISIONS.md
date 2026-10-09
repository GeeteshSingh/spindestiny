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

**Decision:** Vercel for hosting; Vercel Postgres (Neon) or Supabase as managed PostgreSQL.

**Rationale:** Zero-config Next.js deployment. Both Neon and Supabase support Prisma and are compatible with Vercel's connection pooling. The application is portable to other providers.

---

## ADR-007: `--turbopack` build flag

**Date:** Phase 0
**Status:** Decided — dev only

**Context:** `create-next-app` adds `--turbopack` to both `dev` and `build` scripts.

**Decision:** Keep `--turbopack` for `dev` (faster HMR), remove from `build` (Turbopack build is still experimental).

**Rationale:** Turbopack dev is stable in Next.js 15. Turbopack production builds remain experimental. Standard webpack build is more reliable for production.
