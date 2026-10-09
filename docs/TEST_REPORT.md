# SpinDestiny — Test Report

> Actual test results are recorded here after each phase.
> Never record results that were not actually executed.

## Phase 0 — Bootstrap

Results were reported in the Phase 0 commit message (typecheck, lint, vitest, build, `GET /api/health`) but were not recorded here at the time. Re-verified during Phase 1: see below. Note that `npm run format:check`, which CI runs, was **failing on 16 files** at the Phase 0 commit; this was fixed in Phase 1.

## Phase 1 — Design system and routes

**Date:** 2026-10-10
**Environment:** Linux, Node 22, Chromium headless shell 156 (Playwright 1.64.0), production build (`next start`)

| Check                                             | Command                                             | Result                                                                                                                                     |
| ------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Type check                                        | `npm run typecheck`                                 | PASS (exit 0)                                                                                                                              |
| Lint                                              | `npm run lint`                                      | PASS (exit 0, no warnings)                                                                                                                 |
| Formatting                                        | `npm run format:check`                              | PASS                                                                                                                                       |
| Unit tests                                        | `npm run test:run`                                  | PASS, 19/19 (nav links map to page files, wheel ids unique, `cn`)                                                                          |
| Production build                                  | `npm run build`                                     | PASS, 20 static pages generated                                                                                                            |
| E2E suite                                         | `npm run build && npm run test:e2e`                 | PASS, 67/67                                                                                                                                |
| Routes: 200, one `h1`, >150 chars of main text    | `tests/e2e/routes.spec.ts`                          | PASS on all 16 page routes                                                                                                                 |
| No console errors (production)                    | `tests/e2e/routes.spec.ts`                          | PASS on all 16 page routes                                                                                                                 |
| No console errors or warnings (`next dev`)        | one-off Playwright script (not in the suite)        | PASS on all 16 page routes; dev server log clean                                                                                           |
| Unknown character id / unknown route              | `tests/e2e/routes.spec.ts`                          | PASS, HTTP 404                                                                                                                             |
| No cookies set                                    | `tests/e2e/routes.spec.ts`                          | PASS (backs the cookie-policy statement)                                                                                                   |
| All internal links resolve                        | `tests/e2e/routes.spec.ts`                          | PASS                                                                                                                                       |
| `noindex` on /admin, /account, /characters/demo   | `tests/e2e/routes.spec.ts`                          | PASS                                                                                                                                       |
| No horizontal overflow, 320/375/390/768/1024/1440 | `tests/e2e/responsive.spec.ts`                      | PASS on all routes at all widths                                                                                                           |
| Reflow at 200% text (640px viewport)              | `tests/e2e/responsive.spec.ts`                      | PASS (initially failed on `/` and `/spin`; fixed with rem-based grid columns)                                                              |
| axe-core (WCAG 2.0/2.1/2.2 A+AA + best practice)  | `tests/e2e/a11y.spec.ts`                            | PASS: zero serious/critical violations on 16 routes at 375px and 1280px (initially failed on `/characters/demo` for `dl` structure; fixed) |
| Keyboard: skip link, mobile menu, Escape          | `tests/e2e/interaction.spec.ts`                     | PASS                                                                                                                                       |
| Reduced motion disables wheel animation           | `tests/e2e/interaction.spec.ts`                     | PASS                                                                                                                                       |
| Lighthouse 12 (mobile, default throttling)        | `npx lighthouse@12` against `next start`            | `/`: Perf 92, A11y 100, BP 100, SEO 100. `/spin`: 89/100/100/100. `/leaderboards`: 97/100/100/100. `/how-it-works`: 97/100/100/100         |
| Database: compose up + Prisma connect             | `docker-compose up -d`, `npx prisma migrate status` | PASS with Compose v1.29.2; Prisma reached `localhost:5434` from a simulated fresh checkout                                                 |

### Not run in Phase 1

- Firefox and WebKit: only Chromium is installed and configured.
- Manual screen-reader testing (NVDA/VoiceOver): not performed.
- Real-device touch testing: not performed (viewport emulation only).
- Docker Compose v2 (`docker compose`): not installed on the dev machine; the file uses only syntax v2 supports, but it was not executed with v2.

### Known issues

- Lighthouse reports CLS 0.153 on `/` and `/spin`, attributed to the footer. Not reproducible with throttled Playwright emulation (zero layout-shift entries). Most likely the display font swap; the generated "Grenze Fallback" face fails to load on this machine. To be addressed in the performance phase.
- Running `next build` after `next dev --turbopack` in the same checkout failed once with `Invariant: no direct app page entry found for /_not-found`. A build from a fresh `.next` directory succeeded. If you see this, delete `.next` and rebuild.

### Final re-verification before the Phase 1 commit (2026-10-10)

Run from a fresh `.next`: `npm run lint` exit 0, `npm run typecheck` exit 0, `npm run format:check` exit 0, `npm run test:run` 19/19 pass, `npm run build` exit 0 (20 static pages), `npx playwright test` 67/67 pass. Lighthouse was not re-run; the scores above are from the earlier run on the same code.
