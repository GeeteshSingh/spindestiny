# Phase 11 — Deployment and Launch Readiness

> Report created 2026-10-10. All changes **uncommitted**. Nothing was deployed or published.

## 1. Phase summary

| Item         | Detail                                                                                                                            |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Phase        | 11: Vercel config, deployment guide, operations runbook, launch checklist                                                         |
| Objective    | Anyone can run the project from a fresh checkout and deploy it; launch readiness is assessed honestly                             |
| Status       | Complete for documentation and local verification. Production deployment is not performed (needs your authorisation and accounts) |
| Dependencies | Phases 0–10                                                                                                                       |
| Assumptions  | Vercel + a managed Postgres from the Vercel Marketplace; Vercel Cron for retention cleanup                                        |

## 2. Acceptance criteria

| Criterion                                                 | Status   | Evidence                                                                                                                                                                                                                                                                    |
| --------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fresh checkout → local dev works with documented steps    | **PASS** | Fresh copy: `npm ci` → `prisma migrate deploy` → `npm run db:seed` → `npm run dev`: health ok, five pages 200, a v2 session created. A throwaway DB replaced the documented local DB so yours was untouched; `db:up` was skipped because your container was already running |
| Launch checklist honestly assessed with blockers labelled | **PASS** | `docs/LAUNCH_CHECKLIST.md`: every item is DONE (local), OPEN or BLOCKED, with [BLOCKER] and [REVIEW] marks                                                                                                                                                                  |

## 3. Implementation details

- **Fix found by the fresh-checkout test:** nothing generated the Prisma client after install, which broke `npm run dev` and the tests. Added `"postinstall": "prisma generate --config prisma/config.ts"` (a root script, allowed by npm 12).
- **Scheduled retention cleanup:**
  - `src/lib/cron/handler.ts` and `GET /api/cron/cleanup`
  - authorised by a constant-time check of `Authorization: Bearer $CRON_SECRET`
  - refuses everything without a secret of ≥ 32 characters
  - `vercel.json` cron runs daily at 03:17 UTC
- **Docs:**
  - `DEPLOYMENT.md` rewritten: verified local steps, variable inventory, first deploy, DNS and HTTPS, migrations and rollback, logging, monitoring, backups, integrations
  - `OPERATIONS_RUNBOOK.md` completed: rotation, migrations, rollback, logs, privacy requests, ads, UPI, retention, disabling auto-publish
  - `LAUNCH_CHECKLIST.md`: honest per-item status
  - `README.md`: quick start fixed (the old text said there was no seed and no tables), plus a docs index
  - `ASSET_LICENSES.md`: OFL bundling task, antihero art, dependency licences
  - `.env.example`: `CRON_SECRET`
- No database or schema changes. No new dependencies.

Files:

- New: `src/lib/cron/handler.ts`, `src/app/api/cron/cleanup/route.ts`, `vercel.json`, `tests/integration/cron.test.ts`, this report.
- Modified: `package.json`, `.env.example`, `README.md`, and docs (`DEPLOYMENT.md`, `OPERATIONS_RUNBOOK.md`, `LAUNCH_CHECKLIST.md`, `ASSET_LICENSES.md`, `PHASE_GATES.md`, `IMPLEMENTATION_PLAN.md`, `TEST_REPORT.md`).

## 4. Testing evidence

| Check                                     | Result                                                                                                   |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Fresh `npm ci` (before and after the fix) | before: no Prisma client; after: client generated, `tsx` works                                           |
| Fresh-copy dev run                        | see section 2                                                                                            |
| `npm run test:integration`                | 151/151 (7 new cron tests)                                                                               |
| `npx vitest run`                          | 518/518                                                                                                  |
| Lint, types, format                       | PASS                                                                                                     |
| Cleanup                                   | throwaway DBs dropped; fresh dev server stopped; only `postgres`, `spindestiny` and the templates remain |

**Not run:** a Vercel deployment, domain and DNS, a managed database, Vercel Cron in production, Upstash, SMTP and a real-browser pass.

## 5. Manual verification checklist

1. On a clean clone, follow the README quick start; expect `/` to load.
2. Optional: set `ADMIN_EMAIL` and `ADMIN_PASSWORD`, run `npm run db:seed`, and sign in at `/admin/login`. "Launch readiness" lists the missing operator details.
3. Locally, `CRON_SECRET=<32+ chars>` in `.env.local`, then run `curl -H "Authorization: Bearer <secret>" localhost:3000/api/cron/cleanup`. Expect `{"ok":true,"expired":…,"deleted":…}`; without the header, 401.
4. When ready to deploy, follow `docs/DEPLOYMENT.md` section 3. Deploying needs your explicit go-ahead.

## 6. Outstanding work

- **Launch blockers** (`LAUNCH_CHECKLIST.md`):
  - operator details
  - legal review
  - the trademark search
  - a production database and backups
  - an E2E run
  - the real-browser accessibility review
- **Recommended:** Sentry (with PII scrubbing), Upstash, bundling the OFL licence text.

## 7. Handoff

- **Ready for review:** yes.
- **Can dependent phases proceed?** Batch C (Phases 12–14) is post-launch scope you've authorised; it doesn't depend on deployment.
- **Decisions needed:** deployment authorisation and accounts, whenever you choose.

## Report history

- 2026-10-10: created.
