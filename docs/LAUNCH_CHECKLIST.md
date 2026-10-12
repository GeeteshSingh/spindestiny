# SpinDestiny — Launch Checklist

> Assessed honestly on 2026-10-10 (Phase 11). Status values:
>
> - **DONE (local)**: verified locally; not yet verified in production
> - **OPEN**: work remains
> - **BLOCKED**: depends on you or a third party
> - **[BLOCKER]**: can't launch without it
> - **[REVIEW]**: needs professional review
>
> Nothing has been deployed. Latest assessment: `docs/phase-reports/FINAL_READINESS_REVIEW.md` (2026-10-10): **not ready for public launch**. Instagram publishing and advertising are deferred and are not launch blockers.

## Technical

| Item                                                                                  | Status                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Production build succeeds (`npm run build`)                                           | DONE (local, Phase 10)                                                                                                                                                                                                                             |
| All unit and integration tests pass                                                   | DONE (local, 2026-10-10: 655 unit, 206 integration, incl. 14 reel-pipeline scenarios)                                                                                                                                                              |
| [BLOCKER] All E2E tests pass on a production-like environment                         | OPEN: written, never run (browser restriction)                                                                                                                                                                                                     |
| Zero high/critical npm audit vulnerabilities                                          | Production deps: 0. Dev-only: 1 advisory (GHSA-vfj7-8cjw-p6xm, `braces` ≤ 3.0.3, no patched release) counted 5× along the `eslint-config-next` chain; not in production bundles. **Owner risk acceptance needed** (`FINAL_READINESS_REVIEW.md` §5) |
| Lighthouse ≥ 90 on key pages                                                          | OPEN: needs a browser                                                                                                                                                                                                                              |
| No PII in server logs or public API responses                                         | DONE (local, Phase 8 tests)                                                                                                                                                                                                                        |
| Security headers configured and verified                                              | DONE (local headers checked; HTTPS behaviour applies only on the real domain)                                                                                                                                                                      |
| Rate limiting active in production                                                    | OPEN: works per instance; set Upstash for cross-instance limits                                                                                                                                                                                    |
| [BLOCKER] Database migrations applied to production                                   | OPEN: no production DB yet                                                                                                                                                                                                                         |
| [BLOCKER] Database backups configured                                                 | BLOCKED: managed provider not chosen                                                                                                                                                                                                               |
| Error monitoring configured                                                           | OPEN: not integrated (Sentry recommended)                                                                                                                                                                                                          |
| Owner analytics (`/admin/analytics`)                                                  | DONE (local, 2026-10-11: unit, integration, HTTP smoke); **off by default**; enabling needs your approval of the privacy disclosure (`docs/ANALYTICS.md` §5). Not a launch blocker                                                                 |
| Health endpoint responding                                                            | DONE (local)                                                                                                                                                                                                                                       |
| Retention cleanup scheduled                                                           | DONE in code (`vercel.json` cron + `CRON_SECRET`); needs a deployment                                                                                                                                                                              |
| [BLOCKER] Real-browser accessibility review (keyboard, screen reader, contrast, zoom) | OPEN: manual                                                                                                                                                                                                                                       |

## Business and content — [BLOCKER]

| Item                                                            | Status                                                            |
| --------------------------------------------------------------- | ----------------------------------------------------------------- |
| Legal operator name configured (`OPERATOR_NAME`)                | DONE: "Geetesh Singh" in site config (2026-10-12)                 |
| Business contact address (`OPERATOR_ADDRESS`)                   | BLOCKED (operator)                                                |
| Support email (`SUPPORT_EMAIL`)                                 | BLOCKED (operator)                                                |
| Grievance contact (`GRIEVANCE_OFFICER_NAME`, `GRIEVANCE_EMAIL`) | BLOCKED (operator)                                                |
| Governing law and policy effective date                         | BLOCKED (operator + counsel)                                      |
| Policy pages reflect the actual implementation                  | DONE (drafts describe the implemented app; marked pending review) |

`/admin` → Launch readiness lists whichever operator details are still missing.

## UPI donations — [BLOCKER if enabled]

| Item                                         | Status             |
| -------------------------------------------- | ------------------ |
| `UPI_ID` is the operator's verified UPI ID   | BLOCKED (operator) |
| `UPI_RECIPIENT_NAME` is the actual recipient | BLOCKED (operator) |
| No misleading donation language              | DONE (tested)      |

## Advertising — [BLOCKER if enabled]

| Item                          | Status                            |
| ----------------------------- | --------------------------------- |
| Ad network publisher approval | BLOCKED (operator), not applied   |
| Ad consent behaviour tested   | DONE (unit); E2E written, not run |
| No ad scripts before consent  | DONE (unit + HTTP)                |

## Legal — [REVIEW]

| Item                                                                            | Status                                                                                  |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| DPDP Act compliance assessed by counsel                                         | BLOCKED (counsel)                                                                       |
| Age restriction requirements                                                    | BLOCKED (counsel); terms leave it open                                                  |
| Tax treatment of donations                                                      | BLOCKED (tax adviser)                                                                   |
| All policy pages reviewed by counsel                                            | BLOCKED (counsel)                                                                       |
| Asset licences verified (`ASSET_LICENSES.md`)                                   | OPEN: OFL font licence text not bundled (no `public/` yet); reel asset checklist passes |
| [BLOCKER] Trademark/franchise search for every name-list entry and trait option | BLOCKED (operator/counsel)                                                              |

## Infrastructure

| Item                                                                             | Status              |
| -------------------------------------------------------------------------------- | ------------------- |
| `DATABASE_URL` → production managed PostgreSQL                                   | OPEN                |
| `APP_HMAC_SECRET` (≥ 32 chars)                                                   | OPEN (deploy-time)  |
| `CRON_SECRET` (≥ 32 chars)                                                       | OPEN (deploy-time)  |
| `NEXT_PUBLIC_SITE_URL` = production https origin                                 | OPEN (deploy-time)  |
| Admin account seeded with a strong password; `ADMIN_PASSWORD` removed afterwards | OPEN (deploy-time)  |
| HTTPS enforced, domain and DNS                                                   | OPEN (Vercel + DNS) |
| Upstash Redis for cross-instance limits                                          | OPEN (recommended)  |
| SMTP for the contact form                                                        | OPEN (optional)     |

## Post-launch features (Phases 12–15)

Not launch requirements. See their reports for status. External credentials are needed: Instagram (Meta app review) and Vercel Blob.

| Item                                                                              | Status                                                                                                                                |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Reel rendering verified with a real MP4 (`npm run reel:worker`)                   | OPEN: manual (needs headless Chrome)                                                                                                  |
| Reel asset checklist passes (`npm run assets:check`)                              | DONE (local: 5 assets)                                                                                                                |
| Vercel Blob store connected (`BLOB_READ_WRITE_TOKEN`, `REEL_STORAGE=blob`)        | BLOCKED (operator): no token, no linked Vercel project; local disk is the provider in effect; no upload ever made (review 2026-10-10) |
| Render worker host chosen and running                                             | BLOCKED (operator)                                                                                                                    |
| Meta app, professional account, App Review, long-lived token                      | BLOCKED (operator / Meta)                                                                                                             |
| One reel published with approval and checked on Instagram                         | BLOCKED (needs the items above)                                                                                                       |
| Counsel: featuring generated characters on social media (draft terms disclose it) | BLOCKED (counsel)                                                                                                                     |
