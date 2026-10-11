# GitHub and Deployment Preparation

> Prepared 2026-10-11 for the domain `spindestiny.qd.je`. Nothing has been created, committed, pushed, deployed or migrated. Every step marked **[approval]** waits for your explicit go-ahead. No secret values appear in this document.

## 1. Recommendation

**Host:** Vercel Hobby (free) for the website and cron, plus Neon Free (Postgres). This keeps the current Next.js architecture unchanged, and nothing is mandatory to pay.

| Item                                    | Choice                              | Mandatory monthly cost | Conditions                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------- | ----------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| App hosting, HTTPS, cron (2 daily jobs) | Vercel Hobby                        | **$0**                 | Hobby is personal and **non-commercial only**. Per Vercel's fair-use guidelines, _"asking for donations does not fall under commercial usage"_, but **ads do**, and so does any payment from visitors. Enabling ads later requires Vercel Pro (**$20 per developer seat per month**). Other limits: 1 M function invocations, 100 GB transfer, 4 CPU-hours a month, 1 hour of runtime logs |
| Database                                | Neon Free                           | **$0**                 | Limits per your planning document (1 GB per project; verify compute and restore limits at signup). Use Neon's **pooled** connection string. Not a backup plan by itself (§6, step 9)                                                                                                                                                                                                       |
| Cross-instance rate limits              | Upstash Redis free tier (optional)  | $0                     | Without it, limits apply per server instance (documented weaker mode)                                                                                                                                                                                                                                                                                                                      |
| Domain                                  | `spindestiny.qd.je` (already yours) | $0                     | You must confirm the `qd.je` DNS panel allows a CNAME (or A) record for this name                                                                                                                                                                                                                                                                                                          |
| Reel storage (Blob) and render worker   | **Deferred**                        | $0 now                 | The render worker needs headless Chrome and a separate host; Vercel functions can't run it. Not needed for launch                                                                                                                                                                                                                                                                          |
| Email (contact form), ads, Instagram    | Deferred or off                     | $0                     | The contact form stays hidden without SMTP                                                                                                                                                                                                                                                                                                                                                 |

**Estimated mandatory cost: $0 a month, under these free-tier assumptions:**

- no ads;
- traffic within Hobby and Neon free limits;
- no reels.

**Paid only if you choose:**

- Vercel Pro, if you enable ads or otherwise go commercial;
- Neon or Upstash paid tiers, if you outgrow the free limits;
- a backup destination, if you choose a paid one.

**Alternatives considered:**

- **Netlify Free** allows commercial use, but its Next.js adapter lags by about a release, and the app would need re-validation. Worth it only once ads are switched on, as a way to avoid Vercel Pro.
- **Cloudflare Workers (OpenNext)** needs runtime and bundle-size changes.
- **Render Free** sleeps when idle, its free Postgres expires after 30 days, and its disk is ephemeral.
- **A self-managed VM** gives $0 hosting, but all patching, TLS and backups would be on you.

## 2. Findings

### Blockers (before a public launch)

1. **Two files must never be committed**, and are excluded from the plan below:
   - `reference.mp4` (third-party reference video, 21 MB);
   - `domain-certificate-spindestiny.qd.je.pdf` (your domain registration document; likely personal data).
2. **Operator details and legal review:** the 7 operator variables and counsel sign-off (`FINAL_READINESS_REVIEW.md` §8).
3. **Manual browser QA:** you, against `spindestiny_local_test`.
4. **Hosted Postgres not yet created; backups not configured.**
5. **OFL font licence text not bundled.** I can do this; it's a small change.
6. **Uncommitted work (Phases 4A, 6–15, analytics):** needs your review, then the commit and push in §5.

### Warnings

- **`npm run db:reset`** exists and acts on whatever `DATABASE_URL` points to. `.env.local` points at your original `spindestiny` database, so running it would wipe that database. **Don't run it.** I recommend replacing it with a guarded script that refuses that database and any remote host.
- **Local Docker credentials:** `docker-compose.yml` and `.env.example` contain the local Docker password (`spindestiny_dev`). That's intended for local development only. Never reuse it for a hosted database.
- **`.env.local` housekeeping:** it holds unused `NEXTAUTH_*` values and a seeding `ADMIN_PASSWORD`. Proposed cleanup: delete those three lines. I won't edit the file without your OK.
- **Health check:** `/api/health` is liveness only. It doesn't check the database, so a broken `DATABASE_URL` still returns 200.
- **Logs:** Vercel Hobby keeps runtime logs for 1 hour, and no error monitoring is integrated.
- **Dev-dependency audit:** 1 dev-only advisory (`braces`, no fix). Production dependencies: 0.
- **Formatting check:** `npm run format:check` fails only on your `docs/SpinDestiny_Launch_Plan_and_Claude_Tasks.md`, which isn't Prettier-formatted. It would fail CI. Options: let me format it, or add it to `.prettierignore`.
- **Your dev database:** the original `spindestiny` database is 6 migrations behind. That's harmless; it stays untouched.

### Optional improvements

- A database readiness check (e.g. `/api/health?db=1`).
- Sentry or another error monitor.
- Upstash rate limiting.
- A CI workflow running lint, typecheck, unit tests and `npm audit --omit=dev`.
- A `.prettierignore` entry for owner documents.

### Audit results

| Check                                                                                                                                                                                                 | Result                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Git history (14 commits, every unique file version) scanned for private keys and for GitHub, AWS, Slack, Stripe, Vercel Blob, Meta and OpenAI tokens, credentialed database URLs and assigned secrets | **No real secrets.** The only matches are placeholders in `.env.example` (`USER:PASSWORD@HOST`, `replace-…`, `change-me`), a usage comment in `scripts/run-e2e.mjs` and a fake fixture in `tests/unit/server/security.test.ts` |
| Paths ever committed                                                                                                                                                                                  | Only `.env.example` among env, key, dump or video file types                                                                                                                                                                   |
| Working tree (files that would be committed)                                                                                                                                                          | Same placeholder matches only                                                                                                                                                                                                  |
| Ignored and never committed                                                                                                                                                                           | `.env.local`, `.claude/settings.local.json`, `node_modules/`, `.next/`, `.reels/`, `test-results/`, `playwright-report/`, `*.tsbuildinfo`, `next-env.d.ts`                                                                     |
| Local DB data, dumps, Docker volumes                                                                                                                                                                  | None in the repository; data lives in the Docker volume, outside Git                                                                                                                                                           |
| Generated videos                                                                                                                                                                                      | None (`.reels/` absent and ignored)                                                                                                                                                                                            |
| Git identity                                                                                                                                                                                          | `user.name` and `user.email` are set (values not shown)                                                                                                                                                                        |
| Remote                                                                                                                                                                                                | None configured; branch `main`; one staged rename (`src/app/admin/page.tsx → src/app/admin/(console)/page.tsx`)                                                                                                                |
| GitHub CLI                                                                                                                                                                                            | `gh` 2.45.0, signed in as **GeeteshSingh** (token not shown)                                                                                                                                                                   |
| `GeeteshSingh/spindestiny`                                                                                                                                                                            | Doesn't exist yet (read-only lookup)                                                                                                                                                                                           |

## 3. Environment variables (names only)

`.env.example` documents every variable.

| Variable                                                                                                                                    | Production                                         | Type               | Configure where / notes                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                                                                              | **Required**                                       | Secret             | Vercel env (Production and Preview, **separate databases**). Neon pooled URL with `sslmode=require`                                                  |
| `APP_HMAC_SECRET`                                                                                                                           | **Required** (the app refuses to start without it) | Secret             | ≥ 32 random characters (`openssl rand -base64 48`)                                                                                                   |
| `NEXT_PUBLIC_SITE_URL`                                                                                                                      | Recommended                                        | Public             | `https://spindestiny.qd.je` (or the `.vercel.app` URL until DNS works). Without it, canonical and social-preview URLs point at localhost. Build-time |
| `CRON_SECRET`                                                                                                                               | Recommended                                        | Secret             | ≥ 32 random characters. Without it, retention clean-up never runs; the app still works                                                               |
| `OPERATOR_NAME`, `OPERATOR_ADDRESS`, `SUPPORT_EMAIL`, `GRIEVANCE_OFFICER_NAME`, `GRIEVANCE_EMAIL`, `GOVERNING_LAW`, `POLICY_EFFECTIVE_DATE` | **Required for public launch**                     | Public facts       | Your real details, after legal review                                                                                                                |
| `SUPPORT_PHONE`                                                                                                                             | Optional                                           | Public fact        | —                                                                                                                                                    |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`                                                                                                             | Only while seeding                                 | Secret (password)  | Use from your machine for `npm run db:seed` against the hosted DB, then discard. Don't store `ADMIN_PASSWORD` in Vercel                              |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                                                                                        | Recommended                                        | Secret (token)     | Both or neither                                                                                                                                      |
| `RATE_LIMIT_NEW_SESSIONS_PER_HOUR`, `RATE_LIMIT_NEW_SESSIONS_PER_MINUTE`, `RATE_LIMIT_REVEALS_PER_MINUTE`                                   | Optional                                           | Config             | Defaults 10, 3, 60                                                                                                                                   |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `CONTACT_RECIPIENT_EMAIL`                                                  | Optional                                           | `SMTP_PASS` secret | The contact form is hidden without them                                                                                                              |
| `UPI_ID`, `UPI_RECIPIENT_NAME`                                                                                                              | Optional                                           | Public facts       | Only your verified UPI ID; after counsel review of donations                                                                                         |
| `ANALYTICS_ENABLED`                                                                                                                         | Optional (off)                                     | Config             | `true` only after you approve the disclosure. Build-time                                                                                             |
| `ANALYTICS_COUNTRY_HEADER`, `ANALYTICS_RETENTION_DAYS`                                                                                      | Optional                                           | Config             | Country is automatic on Vercel                                                                                                                       |
| `MEDIA_ALLOWED_ORIGINS`                                                                                                                     | Optional                                           | Config             | Only with Blob previews                                                                                                                              |
| `NEXT_PUBLIC_ADS_ENABLED`, `NEXT_PUBLIC_AD_SCRIPT_URL`, `NEXT_PUBLIC_AD_CLIENT`, `NEXT_PUBLIC_AD_SLOT_ID`, `ADS_ALLOWED_ORIGINS`            | **Leave unset**                                    | —                  | Ads deferred (and commercial use on Vercel)                                                                                                          |
| `REEL_STORAGE`, `BLOB_READ_WRITE_TOKEN`, `REEL_LOCAL_DIR`, `REEL_WORKER_POLL_MS`                                                            | **Leave unset**                                    | Token secret       | Reels deferred                                                                                                                                       |
| `INSTAGRAM_USER_ID`, `INSTAGRAM_ACCESS_TOKEN`, `INSTAGRAM_API_VERSION`, `INSTAGRAM_PUBLISHING_ENABLED`                                      | **Leave unset**                                    | Token secret       | Instagram deferred; publishing is off unless exactly `true`                                                                                          |
| `NODE_ENV`, `VERCEL`                                                                                                                        | Set by the platform                                | —                  | Don't set by hand                                                                                                                                    |
| `TEST_DATABASE_URL`, `SHADOW_DATABASE_URL`                                                                                                  | Never in production                                | Secret             | Local tests only                                                                                                                                     |

**Not used:** `NEXTAUTH_SECRET` and `NEXTAUTH_URL`. They exist in your `.env.local` only and can be deleted.

## 4. Technical review (for deployment)

- **Prisma 7:**
  - The datasource URL comes from `prisma/config.ts`, not the schema; it reads `DATABASE_URL`.
  - `postinstall` and `build` run `prisma generate` only. **No build step runs migrations.**
  - Migrations must be applied deliberately with `npm run db:migrate:prod`.
- **Migrations:** 10 migrations, all additive except `20261011000000_character_id_collation` (runbook notes). Each was verified on throwaway databases with a drift check.
- **Connections:** the `@prisma/adapter-pg` pool, one client per server instance. Use Neon's pooled hostname to stay within connection limits on serverless.
- **Storage:** the website never writes files. Reels write to local disk only in the separate worker (deferred), and the website's functions contain no Remotion or Chrome (verified in the build traces). **Nothing prevents serverless deployment.**
- **Cron:** `vercel.json` has two daily jobs (cleanup at 03:17 UTC, reel selection at 03:47 UTC), within Hobby's daily-cron limit. Reel selection is harmless with reels off.
- **Admin seeding:** `prisma/seed.ts` reads `ADMIN_EMAIL` and `ADMIN_PASSWORD` (≥ 12 characters), stores only a scrypt hash, and refuses the placeholder.

## 5. GitHub preparation **[approval]**

### Proposed repository

**`github.com/GeeteshSingh/spindestiny`**, visibility **private**, owner **GeeteshSingh** (the signed-in `gh` account).

### Proposed `.gitignore` addition (not yet applied)

```gitignore
# Owner's private files: never commit
/reference.mp4
/domain-certificate-*.pdf
```

### Your decision needed

Include `docs/SpinDestiny_Launch_Plan_and_Claude_Tasks.md` in the commit? It contains no secrets (I read it). My default: include it.

### Commit plan

One commit on `main`, preserving the existing 14 commits:

```
git add .gitignore   # after the addition above
git add -A           # .gitignore keeps the two private files out
git status           # verify that reference.mp4 and the PDF are absent
git commit -m "Phases 4A and 6–15, owner analytics and launch documentation" -m "<summary of phases; see docs/phase-reports>"
```

That commits **233 paths**: 158 new, 74 modified and 1 rename. They're listed in the appendix.

### Push plan

There's no force-push, no history rewrite and no settings change:

```
gh repo create GeeteshSingh/spindestiny --private --source=. --remote=origin --description "SpinDestiny"
git push -u origin main
gh repo view GeeteshSingh/spindestiny --json visibility,defaultBranchRef   # expect PRIVATE, main
git ls-remote origin main                                                  # matches local HEAD
```

## 6. Deployment runbook (after the push; each step **[approval]**)

1. **Neon:** create the project in a region near your users (e.g. Singapore or Mumbai). Create two databases or branches: `staging` and `production`. Copy each pooled connection string into Vercel env vars only, never into files or chat.
2. **Migrate staging** from your machine, after checking the host in the URL:

   ```bash
   DATABASE_URL="<staging pooled url>" npx prisma migrate status --config prisma/config.ts
   DATABASE_URL="<staging pooled url>" npm run db:migrate:prod
   ```

3. **Seed the staging admin:** `DATABASE_URL=… ADMIN_EMAIL=… ADMIN_PASSWORD=… npm run db:seed`, then clear the shell history line.
4. **Vercel:**
   - import the private GitHub repo (framework: Next.js; build command `npm run build`);
   - set the Preview env vars: staging `DATABASE_URL`, `APP_HMAC_SECRET`, `CRON_SECRET`, and `NEXT_PUBLIC_SITE_URL` = the preview URL;
   - keep Deployment Protection (Vercel Authentication) on for previews.
5. **Verify the preview:**
   - `/api/health` → 200;
   - play one character, then reload and resume;
   - leaderboard, character page and OG image;
   - `/admin/login`;
   - response headers: CSP and no `X-Powered-By`;
   - data persists across a redeploy.
6. **Production:** migrate the production database (step 2 with the production URL), seed the admin, then set the Production env vars, including operator details and `NEXT_PUBLIC_SITE_URL=https://spindestiny.qd.je`.
7. **DNS:** in Vercel → Domains, add `spindestiny.qd.je`. Vercel shows the record to create, usually a `CNAME` to `cname.vercel-dns.com` for a subdomain. Add it in the `qd.je` panel, but **don't change nameservers**. Vercel issues HTTPS automatically. Then check HSTS appears on `https://spindestiny.qd.je`.
8. **Cron:** after the first production deploy, confirm both jobs appear in Vercel → Settings → Cron Jobs, and that a run returns 200 in the logs.
9. **Backups:** confirm what Neon Free provides (restore window). Also take a manual `pg_dump` before each migration and weekly; store it encrypted, outside the repository. Do one restore test into a scratch database before launch. **Don't claim backups exist until that restore works.**
10. **Rollback:**
    - **App:** Vercel → Deployments → promote the previous deployment (migrations are additive, so the old build works).
    - **Data:** restore the latest dump or Neon restore into a new database, verify it, then switch `DATABASE_URL`. Never run `db:reset` or `migrate reset` against a hosted database.

## 7. Approvals I need from you (in order)

1. **The `.gitignore` addition and the plan-document choice (§5).** Then I commit locally.
2. **Create the private repo and push (§5).** Then I verify visibility and the pushed commit.
3. _(Optional, anytime)_:
   - delete the `NEXTAUTH_*` and `ADMIN_PASSWORD` lines from `.env.local`;
   - replace `db:reset` with a guarded script;
   - bundle the OFL licence;
   - format or ignore your plan document.
4. **Create the Neon and Vercel accounts yourself** and enter secrets in their dashboards (§6). Then I guide the staging migration and checks step by step.
5. **The DNS record at `qd.je`** (§6, step 7), only after staging passes.

## Appendix: files in the proposed commit

Generated from `git status --porcelain --untracked-files=all`, excluding the two private files. `??` = new, `M` = modified, `RM` = staged rename.

```
 M .env.example
 M .gitignore
 M README.md
 M docs/API.md
 M docs/ARCHITECTURE.md
 M docs/ASSET_LICENSES.md
 M docs/DECISIONS.md
 M docs/DEPLOYMENT.md
 M docs/GAME_RULES.md
 M docs/IMPLEMENTATION_PLAN.md
 M docs/LAUNCH_CHECKLIST.md
 M docs/LEGAL_COMPLIANCE_CHECKLIST.md
 M docs/OPERATIONS_RUNBOOK.md
 M docs/PHASE_GATES.md
 M docs/PRIVACY_DATA_MAP.md
 M docs/SECURITY_THREAT_MODEL.md
 M docs/TEST_REPORT.md
 M next.config.ts
 M package-lock.json
 M package.json
 M prisma/schema.prisma
 M scripts/run-e2e.mjs
 M src/app/about/page.tsx
 M src/app/accessibility/page.tsx
RM src/app/admin/page.tsx -> src/app/admin/(console)/page.tsx
 M src/app/characters/[id]/opengraph-image.tsx
 M src/app/characters/[id]/page.tsx
 M src/app/contact/page.tsx
 M src/app/cookie-policy/page.tsx
 M src/app/globals.css
 M src/app/how-it-works/page.tsx
 M src/app/layout.tsx
 M src/app/page.tsx
 M src/app/privacy-policy/page.tsx
 M src/app/refund-policy/page.tsx
 M src/app/spin/page.tsx
 M src/app/terms/page.tsx
 M src/components/character/character-card.tsx
 M src/components/character/character-crest.tsx
 M src/components/layout/document-page.tsx
 M src/components/spin/presentation.ts
 M src/components/spin/reel.tsx
 M src/components/spin/share-button.tsx
 M src/components/spin/spin-experience.tsx
 M src/components/spin/use-spin-session.ts
 M src/components/spin/wheel-card.tsx
 M src/components/ui/badge.tsx
 M src/components/ui/destiny-wheel.tsx
 M src/config/site.ts
 M src/config/wheels.ts
 M src/lib/api/handlers.ts
 M src/lib/characters/public-query.ts
 M src/lib/characters/public-view.ts
 M src/lib/client/character-card-data.ts
 M src/lib/client/reel.ts
 M src/lib/client/spin-api.ts
 M src/lib/client/spin-state.ts
 M src/lib/generation/rules-schema.ts
 M src/lib/leaderboard/query.ts
 M src/lib/server/public-data.ts
 M src/lib/sessions/service.ts
 M src/lib/sessions/view.ts
 M tests/e2e/interaction.spec.ts
 M tests/e2e/public.spec.ts
 M tests/e2e/routes.ts
 M tests/e2e/spin.spec.ts
 M tests/helpers/public-fixtures.ts
 M tests/helpers/random.ts
 M tests/helpers/spin-fixtures.ts
 M tests/integration/migration.test.ts
 M tests/integration/public-pages.test.ts
 M tests/unit/client/character-card-data.test.ts
 M tests/unit/client/spin-state.test.ts
 M tests/unit/components/spin-experience.test.tsx
 M vitest.integration.config.ts
?? docs/ANALYTICS.md
?? docs/GITHUB_AND_DEPLOYMENT_PREP.md
?? docs/SpinDestiny_Launch_Plan_and_Claude_Tasks.md
?? docs/phase-reports/FINAL_READINESS_REVIEW.md
?? docs/phase-reports/PHASE_04A_AUTOMATED_ROULETTE.md
?? docs/phase-reports/PHASE_06_ADMIN.md
?? docs/phase-reports/PHASE_07_PRIVACY_LEGAL_UPI.md
?? docs/phase-reports/PHASE_08_SECURITY_ACCESSIBILITY_PERFORMANCE.md
?? docs/phase-reports/PHASE_09_ADVERTISING.md
?? docs/phase-reports/PHASE_10_TESTS_AND_BUILD.md
?? docs/phase-reports/PHASE_11_DEPLOYMENT_LAUNCH.md
?? docs/phase-reports/PHASE_12_REEL_GENERATION.md
?? docs/phase-reports/PHASE_13_PUBLISHING.md
?? docs/phase-reports/PHASE_14_ADMIN_REEL_DASHBOARD.md
?? docs/phase-reports/PHASE_15_PIPELINE_TESTING.md
?? prisma/migrations/20261012000000_alignment_antihero/migration.sql
?? prisma/migrations/20261012000100_antihero_path/migration.sql
?? prisma/migrations/20261013000000_admin_moderation_audit/migration.sql
?? prisma/migrations/20261014000000_consent_record/migration.sql
?? prisma/migrations/20261015000000_spin_events_reel_renders/migration.sql
?? prisma/migrations/20261016000000_publishing/migration.sql
?? prisma/migrations/20261017000000_reaction_thresholds/migration.sql
?? prisma/migrations/20261018000000_owner_analytics/migration.sql
?? prisma/seed.ts
?? remotion/composition.tsx
?? remotion/index.ts
?? remotion/public/sfx/impact.wav
?? remotion/public/sfx/land.wav
?? remotion/public/sfx/tick.wav
?? remotion/root.tsx
?? scripts/check-assets.ts
?? scripts/generate-reel-sfx.mjs
?? scripts/reel-worker.ts
?? src/app/admin/(console)/analytics/page.tsx
?? src/app/admin/(console)/audit/page.tsx
?? src/app/admin/(console)/characters/page.tsx
?? src/app/admin/(console)/layout.tsx
?? src/app/admin/(console)/reels/[id]/page.tsx
?? src/app/admin/(console)/reels/page.tsx
?? src/app/admin/(console)/reports/page.tsx
?? src/app/admin/layout.tsx
?? src/app/admin/login/page.tsx
?? src/app/api/admin/characters/[id]/visibility/route.ts
?? src/app/api/admin/publications/[id]/[action]/route.ts
?? src/app/api/admin/publications/route.ts
?? src/app/api/admin/publishing/[action]/route.ts
?? src/app/api/admin/publishing/settings/route.ts
?? src/app/api/admin/reels/[id]/cancel/route.ts
?? src/app/api/admin/reels/[id]/retry/route.ts
?? src/app/api/admin/reels/[id]/video/route.ts
?? src/app/api/admin/reels/route.ts
?? src/app/api/admin/reports/[id]/dismiss/route.ts
?? src/app/api/admin/session/route.ts
?? src/app/api/analytics/collect/route.ts
?? src/app/api/characters/[id]/reports/route.ts
?? src/app/api/consent/route.ts
?? src/app/api/contact/route.ts
?? src/app/api/cron/cleanup/route.ts
?? src/app/api/cron/publish/route.ts
?? src/app/api/cron/reels/route.ts
?? src/app/api/sessions/current/antihero-path/route.ts
?? src/app/privacy-choices/page.tsx
?? src/components/admin/admin-actions.tsx
?? src/components/admin/analytics-view.tsx
?? src/components/admin/reel-actions.tsx
?? src/components/admin/reel-dashboard.tsx
?? src/components/ads/ad-slot.tsx
?? src/components/analytics/analytics-beacon.tsx
?? src/components/legal/consent.tsx
?? src/components/legal/contact-form.tsx
?? src/components/legal/operator-fact.tsx
?? src/components/legal/support-section.tsx
?? src/components/reel-video/reel-frame.tsx
?? src/components/spin/antihero-choice.tsx
?? src/components/spin/roulette-stage.tsx
?? src/components/spin/use-sound.ts
?? src/config/asset-manifest.ts
?? src/config/publishing.ts
?? src/config/reactions.ts
?? src/config/reel-reactions.ts
?? src/config/reel-template.ts
?? src/lib/admin/handlers.ts
?? src/lib/admin/password.ts
?? src/lib/admin/reels-dashboard.ts
?? src/lib/admin/server.ts
?? src/lib/admin/service.ts
?? src/lib/ads/config.ts
?? src/lib/analytics/collector.ts
?? src/lib/analytics/config.ts
?? src/lib/analytics/normalize.ts
?? src/lib/analytics/report.ts
?? src/lib/characters/alignment.ts
?? src/lib/client/analytics.ts
?? src/lib/client/audio.ts
?? src/lib/client/reactions.ts
?? src/lib/consent.ts
?? src/lib/contact/service.ts
?? src/lib/contact/topics.ts
?? src/lib/cron/handler.ts
?? src/lib/forms/handlers.ts
?? src/lib/generation/rules-v2.ts
?? src/lib/generation/rules.ts
?? src/lib/instagram/client.ts
?? src/lib/legal/cookie-inventory.ts
?? src/lib/publishing/selection.ts
?? src/lib/publishing/service.ts
?? src/lib/publishing/state.ts
?? src/lib/reels/assets.ts
?? src/lib/reels/events.ts
?? src/lib/reels/media.ts
?? src/lib/reels/reactions.ts
?? src/lib/reels/script.ts
?? src/lib/reels/service.ts
?? src/lib/reels/sfx.ts
?? src/lib/reels/storage.ts
?? src/lib/reels/thresholds.ts
?? src/lib/reels/worker.ts
?? src/lib/server/business.ts
?? src/lib/server/csp.ts
?? src/lib/server/log.ts
?? src/middleware.ts
?? tests/e2e/admin.spec.ts
?? tests/e2e/consent.spec.ts
?? tests/helpers/mp4.ts
?? tests/helpers/reel-fixtures.ts
?? tests/integration/admin.test.ts
?? tests/integration/analytics.test.ts
?? tests/integration/cron.test.ts
?? tests/integration/forms.test.ts
?? tests/integration/publishing.test.ts
?? tests/integration/reel-admin.test.ts
?? tests/integration/reel-pipeline.test.ts
?? tests/integration/reels.test.ts
?? tests/integration/roulette.test.ts
?? tests/unit/a11y/axe.test.tsx
?? tests/unit/admin/password.test.ts
?? tests/unit/admin/reel-dashboard.test.tsx
?? tests/unit/ads/ad-slot.test.tsx
?? tests/unit/analytics/client.test.tsx
?? tests/unit/analytics/normalize.test.ts
?? tests/unit/client/audio.test.ts
?? tests/unit/client/reactions.test.ts
?? tests/unit/generation/rules-v2.test.ts
?? tests/unit/legal/business.test.ts
?? tests/unit/legal/consent.test.tsx
?? tests/unit/legal/contact.test.ts
?? tests/unit/legal/pages.test.tsx
?? tests/unit/publishing/instagram-client.test.ts
?? tests/unit/publishing/selection.test.ts
?? tests/unit/reels/assets.test.ts
?? tests/unit/reels/events.test.ts
?? tests/unit/reels/media.test.ts
?? tests/unit/reels/reactions.test.ts
?? tests/unit/reels/reel-frame.test.tsx
?? tests/unit/reels/script.test.ts
?? tests/unit/reels/storage.test.ts
?? tests/unit/server/security.test.ts
?? vercel.json
```
