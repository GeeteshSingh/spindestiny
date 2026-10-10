# Phase 10 — Test Suite and Production Build

> Report created 2026-10-10. All changes **uncommitted**.

## 1. Phase summary

| Item         | Detail                                                                                                                                  |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Phase        | 10: full Vitest + Playwright suite, build verification                                                                                  |
| Objective    | Comprehensive automated tests, a verified production build, and honest reporting of anything not run                                    |
| Status       | Unit, integration, lint, types and build verified. Playwright is written for all 12 brief scenarios but **not run** (owner restriction) |
| Dependencies | Phases 0–9                                                                                                                              |
| Assumptions  | Browser execution happens later, with your authorisation or through manual testing                                                      |

## 2. Acceptance criteria

| Criterion                                      | Status           | Evidence                                                                                                            |
| ---------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------- |
| All unit tests pass (output documented)        | **PASS**         | `npx vitest run`: 518/518 (40 files); `npm run test:integration`: 144/144 (7 files); `docs/TEST_REPORT.md` Phase 10 |
| All E2E scenarios pass on the production build | **NOT VERIFIED** | Playwright prohibited. A non-browser HTTP smoke test of the production build passed (see section 4)                 |
| Zero TypeScript errors                         | **PASS**         | Fresh copy: `tsc --noEmit` and `tsc -p tsconfig.test.json` both exit 0                                              |
| Zero ESLint errors                             | **PASS**         | `npm run lint`: 0 problems                                                                                          |

### The brief's required coverage

| Area                                            | Where                                                                  |
| ----------------------------------------------- | ---------------------------------------------------------------------- |
| Generation, bounds, scoring, rarity, versioning | `tests/unit/generation/*`, incl. `rules-v2.test.ts`                    |
| Session idempotency                             | `tests/integration/sessions-api.test.ts`, `roulette.test.ts`           |
| Consent transitions                             | `tests/unit/legal/consent.test.tsx`, `tests/integration/forms.test.ts` |
| Input validation                                | `tests/integration/*` (400 cases), `tests/unit/legal/contact.test.ts`  |
| Leaderboard sorting                             | `tests/unit/leaderboard/*`, `tests/integration/public-pages.test.ts`   |
| Migrations, persistence, leaderboard queries    | `tests/integration/migration.test.ts`, `public-pages.test.ts`          |
| Authorisation, moderation                       | `tests/integration/admin.test.ts`                                      |
| Consent preferences                             | `tests/integration/forms.test.ts`                                      |
| Donation configuration                          | `tests/unit/legal/business.test.ts`, `pages.test.tsx`                  |
| "Analytics gating"                              | No analytics exist; covered by the consent gate tests                  |
| Account deletion                                | Not applicable: no visitor accounts                                    |

E2E scenarios 1–12 are in `tests/e2e/`:

| Scenarios                                                   | File                                                               |
| ----------------------------------------------------------- | ------------------------------------------------------------------ |
| 1–5: landing, spin, all wheels, reveal, share               | `spin.spec.ts`, `public.spec.ts`                                   |
| 6: leaderboards                                             | `public.spec.ts`                                                   |
| 7–10: decline cookies, change consent, ad blocker, donation | `consent.spec.ts` (new)                                            |
| 11–12: mobile, keyboard                                     | `responsive.spec.ts`, `spin.spec.ts`, `interaction.spec.ts`        |
| Admin journey                                               | `admin.spec.ts`; `scripts/run-e2e.mjs` now seeds a throwaway admin |

## 3. Implementation details

- **New:** `tests/e2e/consent.spec.ts`. It adapts to the build's config, skipping with a stated reason when ads are disabled or UPI is unset.
- **Modified:** `scripts/run-e2e.mjs` seeds a random throwaway admin via `prisma/seed.ts` and passes `E2E_ADMIN_EMAIL` and `E2E_ADMIN_PASSWORD` to Playwright only.
- **Docs:** `PHASE_GATES.md`, `IMPLEMENTATION_PLAN.md`, `TEST_REPORT.md`, this report.
- No app code, database or dependency changes in this phase.

## 4. Testing evidence (all run 2026-10-10)

| Check                                            | Result                                                                                                                                                                                                                                                                  |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| format, lint, `git diff --check`                 | PASS                                                                                                                                                                                                                                                                    |
| typecheck (fresh copy, app and tests)            | PASS                                                                                                                                                                                                                                                                    |
| unit / integration                               | 518/518 and 144/144                                                                                                                                                                                                                                                     |
| `next build`                                     | PASS. First-load JS 103 kB shared; `/spin` 132 kB; middleware 34.4 kB                                                                                                                                                                                                   |
| HTTP smoke test (production build, throwaway DB) | 16 routes 200; `/admin` → 307 sign-in; API journey start → 11 ordered reveals; this run hit an **Antihero**: pending choice → choose → completed; character page, OG PNG and API 200; listed on the leaderboard and home; 0 external scripts; no cookies while browsing |
| Admin seed on a throwaway DB                     | works; refuses the placeholder                                                                                                                                                                                                                                          |
| Cleanup                                          | no `sd_test_*` databases left; no servers left running                                                                                                                                                                                                                  |

**Not run:**

- Playwright, all specs.
- Lighthouse.
- CLS and animation frame-rate measurement, screen readers and real devices.

**Earlier issues:** none new in this phase. Flaky and timing issues from earlier phases are documented in their own reports.

## 5. Manual verification checklist

1. To authorise browser tests later: `npm run build && TEST_DATABASE_URL=postgresql://spindestiny:spindestiny_dev@localhost:5434/postgres npm run test:e2e`, with Firefox optional. Expect possible fixes, since these specs have never run against the new flow.
2. Otherwise, follow the manual checklists in the Phase 4A, 6, 7, 8 and 9 reports.

## 6. Outstanding work

- First execution of the Playwright suite, which may need selector or timing fixes.
- Lighthouse and browser performance measurements.

## 7. Handoff

- **Ready for review:** yes, with E2E explicitly not verified.
- **Can dependent phases proceed?** Phase 11 (docs and launch readiness): yes.
- **Decision needed:** when to authorise a Playwright run.

## Report history

- 2026-10-10: created.
