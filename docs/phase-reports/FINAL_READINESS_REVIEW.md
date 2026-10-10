# Final Readiness Review

> Review date 2026-10-10. Scope: everything through Phase 15 (Phase 5 is the last commit, `da81604`; Phases 4A and 6–15 are **uncommitted**). Nothing has been deployed, uploaded or published. No browser was launched in this review or in any phase of this batch.

## 1. Verdict

**NOT READY for public launch.** The product code is complete and passes every automated, non-browser check. But launch needs work that hasn't been done yet: human browser verification, operator and legal information, legal review, and production infrastructure. Instagram publishing and advertising are **deferred** by your decision and don't block a public launch.

After the public-launch blockers in §9 are cleared, the site (without reels on Instagram or ads) would be **conditionally ready** for a controlled launch.

## 2. How to read this review

Status classes used below:

| Class                     | Meaning                                                                                                                          |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Implemented**           | Code exists and builds                                                                                                           |
| **Locally tested**        | Automated non-browser tests pass on this machine (unit, integration against throwaway Postgres, HTTP smoke against `next start`) |
| **Mocked**                | Tested only against a stand-in for an external system (renderer, Blob, Instagram)                                                |
| **Manually unverified**   | Needs a person in a real browser (your restriction: you test manually)                                                           |
| **Externally unverified** | Needs a real third-party service, credentials or deployment                                                                      |
| **Blocked**               | Can't proceed without your input, counsel, or a provider                                                                         |
| **Production-ready**      | Verified in production conditions. **Nothing is in this class yet; nothing has been deployed**                                   |

Evidence sources:

- **Previously verified:** checks run during the phases on 2026-10-10 and recorded in `docs/TEST_REPORT.md` and each phase report. No code has changed since the last full run (only docs have), so those results still apply.
- **Newly verified:** checks run for this review (§10).

## 3. Phase matrix

| Phase                                     | Implemented          | Locally tested                              | Mocked                                                     | Manually unverified                                                                             | Externally unverified / blocked                                              | Report                                           |
| ----------------------------------------- | -------------------- | ------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------ |
| 4A Automated roulette, Antihero, rules v2 | Yes                  | Yes                                         | —                                                          | Sound, animation feel, full spin flow in a browser                                              | —                                                                            | `PHASE_04A_AUTOMATED_ROULETTE.md`                |
| 5 Public pages, leaderboards (committed)  | Yes                  | Yes                                         | —                                                          | Earlier browser checks were done in Phase 4/5 sessions; not repeated since 4A and later changes | —                                                                            | (Phase 5 commit)                                 |
| 6 Admin, moderation, audit                | Yes                  | Yes                                         | —                                                          | Admin UI in a browser                                                                           | Admin seeded with a strong password in production                            | `PHASE_06_ADMIN.md`                              |
| 7 Privacy, legal, consent, contact, UPI   | Yes                  | Yes                                         | SMTP not exercised for real                                | Consent banner and forms in a browser                                                           | **Blocked:** operator details, counsel; SMTP and UPI ID unconfigured         | `PHASE_07_PRIVACY_LEGAL_UPI.md`                  |
| 8 Security, accessibility, performance    | Yes                  | Yes (headers, CSP, redaction, axe in jsdom) | —                                                          | Lighthouse; screen reader; contrast; 200% zoom                                                  | HSTS only on a real HTTPS domain                                             | `PHASE_08_SECURITY_ACCESSIBILITY_PERFORMANCE.md` |
| 9 Advertising adapter                     | Yes (off by default) | Yes                                         | —                                                          | —                                                                                               | **Deferred** (your decision): no network, no approval                        | `PHASE_09_ADVERTISING.md`                        |
| 10 Full suite and build                   | Yes                  | Yes                                         | —                                                          | **Playwright E2E written, never run**                                                           | —                                                                            | `PHASE_10_TESTS_AND_BUILD.md`                    |
| 11 Deployment and launch docs             | Yes                  | Fresh-copy local setup verified             | —                                                          | —                                                                                               | **No deployment, no production DB, backups or domain**                       | `PHASE_11_DEPLOYMENT_LAUNCH.md`                  |
| 12 Spin events, reactions, reel render    | Yes                  | Yes (events, replay, script, frames, jobs)  | Renderer (frames rendered to HTML, synthetic MP4), storage | Watching and hearing a real reel                                                                | **No real Remotion render ever run** (needs headless Chrome); no Blob upload | `PHASE_12_REEL_GENERATION.md`                    |
| 13 Selection and Instagram publishing     | Yes                  | Yes                                         | Instagram (scripted fake)                                  | —                                                                                               | **Deferred** (your decision): no Meta app, account or token                  | `PHASE_13_PUBLISHING.md`                         |
| 14 Admin reel dashboard                   | Yes                  | Yes (+ HTTP smoke of the production build)  | Instagram in tests                                         | Playback, layout, keyboard                                                                      | Depends on 12/13 externals                                                   | `PHASE_14_ADMIN_REEL_DASHBOARD.md`               |
| 15 Reel pipeline E2E (14 scenarios)       | Yes                  | 14/14 pass                                  | Renderer, Blob, Instagram                                  | —                                                                                               | Real render, upload and publish                                              | `PHASE_15_PIPELINE_TESTING.md`                   |

**The mocked tests prove** the pipeline's logic: events, replay, reactions, job safety, validation, state machine, duplicates, credentials handling and privacy.

**They do not prove** any of these:

- that Remotion produces a playable MP4;
- that the fonts, sound and layout look right in the video;
- that Vercel Blob accepts the upload;
- that Instagram accepts and publishes the reel.

## 4. Requirement classification (final launch gate from `instructions.md`)

| Requirement                                  | Status                                                                                                                                                                                       | Evidence                                                          |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Core pages work                              | Locally tested (HTTP 200 smoke, unit/integration); **manually unverified** in a browser since Phase 4A                                                                                       | `TEST_REPORT.md` Phases 10, 14                                    |
| Mobile and desktop layouts verified          | **Manually unverified**                                                                                                                                                                      | No browser runs (restriction)                                     |
| Character generation is server-authoritative | Locally tested                                                                                                                                                                               | Integration suites (sessions, roulette, replay); ADR-026, ADR-031 |
| Public leaderboards functional               | Locally tested                                                                                                                                                                               | Phase 5 tests; Phase 15 scenario 5                                |
| Sharing works                                | Implemented and locally tested (OG image 200, share links); **manually unverified** (native share sheet, social previews)                                                                    | Phase 10 smoke                                                    |
| No fake content or unsupported claims        | Implemented. Operator facts show "not yet published" rather than invented values; no fake publishing; ads never placeholder                                                                  | Phases 7, 9, 13                                                   |
| Ad failures don't break gameplay             | Locally tested (ads disabled; timeout and collapse)                                                                                                                                          | Phase 9; **ads deferred**                                         |
| Donations optional and correctly configured  | Implemented, hidden without a valid config. **Blocked:** `UPI_ID` / `UPI_RECIPIENT_NAME` not set                                                                                             | Phase 7; §6                                                       |
| Privacy and consent behaviour tested         | Locally tested (unit, integration, HTTP); **manually unverified** (banner, withdrawal reload)                                                                                                | Phase 7; `consent.spec.ts` never run                              |
| Legal pages reflect the implementation       | Implemented as drafts marked pending legal review; **blocked on counsel**                                                                                                                    | `LEGAL_COMPLIANCE_CHECKLIST.md`                                   |
| Business disclosures complete                | **Blocked:** none of the 7 operator variables is set (§8)                                                                                                                                    | `/admin` launch-readiness list; §6                                |
| Asset rights documented                      | Implemented; asset checklist passes. **Open:** OFL licence text not yet bundled; trademark/franchise search not done                                                                         | `ASSET_LICENSES.md`, `assets:check`                               |
| Accessibility and security checks complete   | Partly. jsdom axe clean; headers, CSP and redaction tested. **Manually unverified:** Lighthouse, screen reader, contrast, zoom. Dev-dependency audit finding needs your risk acceptance (§5) | Phase 8                                                           |
| Critical automated tests pass                | Yes, locally (previously verified): unit 655/655, integration 206/206; **E2E (Playwright) never run**                                                                                        | `TEST_REPORT.md` Phase 15                                         |
| Deployment and recovery instructions exist   | Implemented (`DEPLOYMENT.md`, `OPERATIONS_RUNBOOK.md`); **never executed** against a real deployment                                                                                         | Phase 11                                                          |
| Required legal and provider reviews complete | **Blocked** (counsel; Meta App Review deferred)                                                                                                                                              | §8                                                                |

## 5. Dependency audit: the "5 high" findings (newly investigated)

The five findings are **one advisory**, counted once for each package in a single chain:

```
eslint-config-next@15.5.27 (devDependency)
  └─ @next/eslint-plugin-next@15.5.27
       └─ fast-glob@3.3.1
            └─ micromatch@4.0.8
                 └─ braces@3.0.3   ← GHSA-vfj7-8cjw-p6xm / CVE-2026-93687
```

- **Advisory:** `braces` ≤ 3.0.3 lacks recursion-depth limits. Deeply nested brace patterns exhaust the stack (a `RangeError` kills the Node process): a denial of service, CVSS 8.7. **Patched versions: none.** 3.0.3 is the latest release, and no workaround is documented.
- **Our exposure: none in production.**
  - `npm ls braces --omit=dev` is empty, and `npm audit --omit=dev` reports 0.
  - None of the production build's server traces include `braces` or `micromatch`, and the application code never imports them.
  - The only code path is ESLint matching **our own** repository file patterns during `npm run lint` or CI. Untrusted input never reaches it.
- **npm's suggested "fix"** (`eslint-config-next@14.2.35`, a semver-major downgrade) would mismatch Next 15 and weaken linting. **Not recommended.**
- **Recommended remediation:**
  1. **Accept the risk** for the dev-only chain and record that decision.
  2. Watch for a patched `braces`, or a `fast-glob` / `@next/eslint-plugin-next` release that drops it.
  3. Re-run `npm audit` at each dependency update.
  4. In CI, gate on `npm audit --omit=dev --audit-level=high`, which is currently clean.
  5. Don't add an `overrides` entry (no patched version exists to point at), and don't downgrade.

## 6. Storage and environment configuration (newly checked; no values printed)

**Storage provider in effect: local disk** (`REEL_STORAGE` unset, so the default `.reels/`). Evidence:

- `.env.local` defines only `DATABASE_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` (names only checked).
- No reel, Blob, Instagram, operator, cron, HMAC or SMTP variables are set there or in the shell environment.
- No `.vercel/` project link; the Vercel CLI isn't installed.
- No `.reels/` directory, so **nothing has ever been rendered** on this machine.

**Conclusion:** no Blob store is configured or proven, and no real upload has ever happened.

Housekeeping:

- The `NEXTAUTH_*` values in `.env.local` have been unused since ADR-027; they're harmless and can be deleted.
- `ADMIN_PASSWORD` should be removed from `.env.local` once you no longer need to re-seed.

**Dev database:** `prisma migrate status` shows 5 unapplied migrations (`20261013000000_admin_moderation_audit` … `20261017000000_reaction_thresholds`, all additive). Phases 6–15 can't be exercised against your `spindestiny` database until you run `npm run db:migrate:prod`. I didn't apply them.

Required for production (names only):

| Purpose                      | Variables / credentials                                                                                                                                                | Required for public launch?              |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Core                         | `DATABASE_URL` (managed Postgres), `APP_HMAC_SECRET` (≥ 32 chars), `NEXT_PUBLIC_SITE_URL` (https), `CRON_SECRET` (≥ 32 chars)                                          | **Yes**                                  |
| Admin seed                   | `ADMIN_EMAIL`, `ADMIN_PASSWORD` (remove after seeding)                                                                                                                 | **Yes**                                  |
| Operator disclosures         | `OPERATOR_NAME`, `OPERATOR_ADDRESS`, `SUPPORT_EMAIL`, `GRIEVANCE_OFFICER_NAME`, `GRIEVANCE_EMAIL`, `GOVERNING_LAW`, `POLICY_EFFECTIVE_DATE` (optional `SUPPORT_PHONE`) | **Yes**                                  |
| Rate limits across instances | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                                                                                                                   | Recommended                              |
| Contact form                 | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `CONTACT_RECIPIENT_EMAIL`                                                                             | Optional (form hidden without them)      |
| Donations                    | `UPI_ID`, `UPI_RECIPIENT_NAME`                                                                                                                                         | Optional (hidden without them)           |
| Reel storage                 | `REEL_STORAGE=blob`, `BLOB_READ_WRITE_TOKEN` (Blob store connected to the Vercel project); `MEDIA_ALLOWED_ORIGINS` for admin previews                                  | Only if reels are produced in production |
| Render worker host           | Same `DATABASE_URL`, `REEL_STORAGE`, Blob token; Node 22+, Chrome Headless Shell (downloaded by Remotion)                                                              | Only for reels                           |
| Instagram (**deferred**)     | `INSTAGRAM_USER_ID`, `INSTAGRAM_ACCESS_TOKEN`, `INSTAGRAM_PUBLISHING_ENABLED`; Meta app with App Review                                                                | No                                       |
| Ads (**deferred**)           | `NEXT_PUBLIC_ADS_*`, `ADS_ALLOWED_ORIGINS`; network approval                                                                                                           | No                                       |

## 7. Real MP4 render and reel pipeline

| Aspect                                                     | Status                                                                                                                            |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Event log → replay → script (correct character data)       | Locally tested on real Postgres                                                                                                   |
| Composition frames (`ReelFrame`)                           | Locally tested in jsdom and server rendering; frames compared with stored data                                                    |
| Remotion bundle compiles (webpack only)                    | Previously verified (Phase 12)                                                                                                    |
| **Real render to MP4** (`npm run reel:worker`)             | **Never run.** It launches headless Chrome, which your browser restriction excludes. Needs your explicit approval or your own run |
| Playable output, fonts, audio, Instagram specs (`ffprobe`) | **Unverified** (depends on the render)                                                                                            |
| Media validator on a real Remotion file                    | **Unverified.** Tested only on synthetic MP4 structures; a real file could expose a parsing edge case                             |
| Blob upload                                                | **Externally unverified** (no token)                                                                                              |
| Instagram container, processing, publish                   | **Externally unverified; deferred**                                                                                               |

## 8. Legal, privacy, consent and donations

What exists:

- Draft policy pages describing the implemented behaviour, marked pending legal review.
- Consent covers advertising only when ads are enabled (none today).
- A minimal consent record.
- A contact form that's hidden without SMTP.
- A UPI donation link that's hidden without a valid ID.
- A privacy data map covering Phases 3–13.

**Operator information you must provide** (I will not invent any of it). These are currently shown as "not yet published":

1. Legal operator name
2. Contact address
3. Support email
4. Grievance officer name
5. Grievance email
6. Governing law / jurisdiction
7. Policy effective date
8. Optional: support phone
9. If donations are wanted: your verified UPI ID and the recipient name

**Counsel review required** (`LEGAL_COMPLIANCE_CHECKLIST.md`):

- DPDP Act assessment
- Age restriction
- Tax treatment of donations
- UPI eligibility
- Ad network terms (deferred)
- Social featuring of generated characters (deferred with Instagram)
- Review of all policy pages
- Trademark/franchise search of every name-list entry and trait option

**No legal approval has been obtained or is claimed.**

**Asset rights still open:** bundle the SIL OFL licence text (there's no `public/` directory yet) and link it from the About page.

## 9. Remaining tasks

| #   | Task                                                                                                                                                                           | Owner                            | Evidence needed                                                 | Blocker / dependency          | Before public launch?         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------- | --------------------------------------------------------------- | ----------------------------- | ----------------------------- |
| 1   | Apply the 5 pending migrations to your dev DB (`npm run db:migrate:prod`)                                                                                                      | You                              | `prisma migrate status`: up to date                             | None                          | Yes (to test)                 |
| 2   | Manual browser pass: spin flow (sound, animation, Antihero), character page, leaderboards, sharing, consent banner, contact, admin (incl. reels), at mobile and desktop widths | You                              | Your notes per page and phase checklist                         | Task 1                        | **Yes**                       |
| 3   | Authorise or run the Playwright suite (`npm run test:e2e`)                                                                                                                     | You (approval), then Claude      | Run output                                                      | Your browser restriction      | **Yes** (or explicit waiver)  |
| 4   | Lighthouse and manual accessibility (keyboard, screen reader, contrast, 200% zoom)                                                                                             | You                              | Scores ≥ 90; findings list                                      | Task 1                        | **Yes**                       |
| 5   | Provide the operator details (§8)                                                                                                                                              | You                              | Values set in production env; `/admin` shows no launch blockers | None                          | **Yes**                       |
| 6   | Counsel review of policies, DPDP, age, donations; trademark/franchise search                                                                                                   | You and counsel                  | Written sign-off; search results                                | Task 5                        | **Yes**                       |
| 7   | Bundle OFL licence text and link it from About                                                                                                                                 | Claude                           | File present; page link                                         | None                          | **Yes**                       |
| 8   | Accept, in writing, the dev-only `braces` risk (§5), and add an `--omit=dev` audit gate to CI                                                                                  | You (decision), Claude (CI step) | Decision recorded in ADR / checklist                            | None                          | Yes (decision)                |
| 9   | Choose a managed Postgres with backups and PITR; set the core env vars (§6)                                                                                                    | You                              | Provider console; `prisma migrate deploy` output                | Account                       | **Yes**                       |
| 10  | Vercel project, domain, HTTPS; deploy; check headers and HSTS; cron runs                                                                                                       | You (accounts), Claude (steps)   | Deployment URL; header check; cron log                          | Task 9                        | **Yes**                       |
| 11  | Seed the production admin with a strong password, then remove `ADMIN_PASSWORD`                                                                                                 | You                              | Sign-in works; env var removed                                  | Task 10                       | **Yes**                       |
| 12  | Upstash for cross-instance rate limits                                                                                                                                         | You                              | Env vars set; limits hold across instances                      | Account                       | Recommended                   |
| 13  | Error monitoring (e.g. Sentry with PII scrubbing), and list it in the privacy policy                                                                                           | Claude (code), you (account)     | Test event received                                             | Account                       | Recommended                   |
| 14  | Remove stale `NEXTAUTH_*` from `.env.local`                                                                                                                                    | You                              | —                                                               | None                          | No                            |
| 15  | Real reel render: run `npm run reel:worker -- --once` (launches headless Chrome) and inspect it with `ffprobe`                                                                 | You (or approve Claude)          | Playable MP4; `ffprobe` values; worker accepts the file         | Task 1; browser restriction   | No (reels optional at launch) |
| 16  | Vercel Blob store and a real upload                                                                                                                                            | You                              | Blob URL plays in `/admin/reels`                                | Task 10                       | No                            |
| 17  | Render worker host                                                                                                                                                             | You                              | Worker logs `reel_worker_step`                                  | Tasks 15–16                   | No                            |
| 18  | Instagram: professional account, Meta app, App Review, token, first approved post                                                                                              | You                              | Permalink of a real post                                        | **Deferred**                  | No                            |
| 19  | Advertising: network approval and configuration                                                                                                                                | You                              | Network approval                                                | **Deferred**                  | No                            |
| 20  | SMTP and UPI configuration (if wanted at launch)                                                                                                                               | You                              | Test message received; UPI link opens your UPI app              | Accounts; counsel (donations) | Only if enabled               |
| 21  | Review and commit the uncommitted work (Phases 4A, 6–15)                                                                                                                       | You (approval)                   | Your approval; then commits                                     | Your review of the reports    | **Yes**                       |

## 10. Commands run for this review (newly verified)

| Command                                                              | Result                                                                                          |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `git status --porcelain` (count)                                     | 156 changed or untracked paths; HEAD `da81604`                                                  |
| `npm audit --json` (parsed)                                          | 5 high, all GHSA-vfj7-8cjw-p6xm via `eslint-config-next`; npm's fix is a semver-major downgrade |
| `npm ls braces micromatch fast-glob --all`                           | Single chain under `eslint-config-next@15.5.27`                                                 |
| `npm ls braces --omit=dev --all`                                     | empty                                                                                           |
| `npm view braces versions`                                           | 3.0.3 is the latest                                                                             |
| Advisory page GHSA-vfj7-8cjw-p6xm (read)                             | Patched versions: none; CVSS 8.7; stack-exhaustion DoS                                          |
| `grep` of the production build's `*.nft.json` traces                 | 0 files reference `braces` / `micromatch`                                                       |
| `.env.local` / shell environment (variable names and set/empty only) | §6                                                                                              |
| `prisma migrate status` (read-only, dev DB)                          | 5 migrations not applied                                                                        |
| `npm run assets:check`                                               | Asset checklist passed (5 assets)                                                               |
| `ls .reels`                                                          | absent (no local renders)                                                                       |
| `npm run format:check` (after doc edits)                             | see final message                                                                               |

Not rerun, because no code has changed since the previous runs:

- unit 655/655, integration 206/206;
- lint, types, fresh-copy `tsc`;
- the production build.

Not run at all:

- any browser, Playwright or Lighthouse;
- the Remotion render;
- a Blob upload;
- any Instagram call;
- deployment.

## Report history

- 2026-10-10: created.

## Correction and update (2026-10-11)

- **Discrepancy:** this review (2026-10-10) said only the original `spindestiny` database existed. A separate `spindestiny_local_test` database now exists (created outside this review) with all migrations up to `20261017000000` applied (`prisma migrate status`: up to date as of 2026-10-11, before the analytics migration). `spindestiny` still has 5 unapplied migrations.
- **New since this review:**
  - owner analytics (ADR-035, migration `20261018000000_owner_analytics`, `docs/ANALYTICS.md`), off by default;
  - your planning document `docs/SpinDestiny_Launch_Plan_and_Claude_Tasks.md`. It is not Prettier-formatted, so `npm run format:check` fails on it until you choose to format it or exclude it.
- The verdict is unchanged: **not ready for public launch**.
