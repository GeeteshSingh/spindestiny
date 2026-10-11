# SpinDestiny — Deployment Guide

> Status: completed in Phase 11 (2026-10-10). Nothing has been deployed; these steps have not
> been executed against a real Vercel project or managed database. The local steps were
> verified from a fresh copy (see `docs/phase-reports/PHASE_11_DEPLOYMENT_LAUNCH.md`).

> **2026-10-11:** the current hosting recommendation, environment inventory, GitHub plan and a step-by-step runbook for `spindestiny.qd.je` are in `docs/GITHUB_AND_DEPLOYMENT_PREP.md`.

## Target

- **Hosting:** Vercel (Next.js 15, Node.js runtime, Fluid Compute).
- **Database:** managed PostgreSQL 16+ (e.g. Neon, Supabase or any Vercel Marketplace Postgres). Only the built-in `"C"` collation is required (ADR-021).
- **Rate limits across instances:** Upstash Redis (optional; without it limits are per instance).
- **Email:** any SMTP provider (contact form only).
- **Video storage** (Phases 12–14): Vercel Blob.

## 1. Local development (verified)

Prerequisites: Node.js 22+, Docker.

```bash
npm ci
cp .env.example .env.local          # DATABASE_URL already points at the local container
npm run db:up                       # or: docker compose up -d   (Postgres on 127.0.0.1:5434)
npx prisma migrate deploy --config prisma/config.ts
# optional, for /admin: set ADMIN_EMAIL and ADMIN_PASSWORD (≥ 12 chars) in .env.local, then
npm run db:seed
npm run dev                         # http://localhost:3000
```

## 2. Environment variables

`.env.example` holds the full inventory. Set them in Vercel → Project → Settings → Environment Variables.

| Variable                                                                                                                                    | Required             | Notes                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                                                                              | yes                  | Managed Postgres connection string (use the provider's pooled URL for serverless)                                                                                                               |
| `APP_HMAC_SECRET`                                                                                                                           | yes (production)     | ≥ 32 random chars (`openssl rand -base64 48`). The app refuses to start without it in production. Rotating it signs everyone out of unfinished sessions                                         |
| `NEXT_PUBLIC_SITE_URL`                                                                                                                      | recommended          | `https://your-domain`. Without it the app runs, but canonical URLs and social preview images point at `http://localhost:3000`. HSTS and `upgrade-insecure-requests` only when https. Build-time |
| `CRON_SECRET`                                                                                                                               | recommended          | ≥ 32 random chars. Without it the app runs, but the cron endpoints refuse every request (no retention clean-up) and detailed readiness codes are unavailable                                    |
| `OPERATOR_NAME`, `OPERATOR_ADDRESS`, `SUPPORT_EMAIL`, `GRIEVANCE_OFFICER_NAME`, `GRIEVANCE_EMAIL`, `GOVERNING_LAW`, `POLICY_EFFECTIVE_DATE` | yes (launch)         | Shown on policy pages; missing ones are listed on `/admin`                                                                                                                                      |
| `SUPPORT_PHONE`                                                                                                                             | no                   |                                                                                                                                                                                                 |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`                                                                                                             | only when seeding    | Remove `ADMIN_PASSWORD` after `npm run db:seed`                                                                                                                                                 |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                                                                                        | recommended          | Both or neither                                                                                                                                                                                 |
| `RATE_LIMIT_*`                                                                                                                              | no                   | Defaults per ADR-018                                                                                                                                                                            |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `CONTACT_RECIPIENT_EMAIL`                                                  | for the contact form | Without them the form isn't shown                                                                                                                                                               |
| `UPI_ID`, `UPI_RECIPIENT_NAME`                                                                                                              | optional             | Operator's verified UPI ID only                                                                                                                                                                 |
| `NEXT_PUBLIC_ADS_ENABLED`, `NEXT_PUBLIC_AD_SCRIPT_URL`, `NEXT_PUBLIC_AD_CLIENT`, `NEXT_PUBLIC_AD_SLOT_ID`, `ADS_ALLOWED_ORIGINS`            | optional             | Only after ad-network approval (ADR-030)                                                                                                                                                        |
| `REEL_STORAGE`, `BLOB_READ_WRITE_TOKEN`, `REEL_LOCAL_DIR`                                                                                   | for reels            | Phase 12. `blob` + token in production; local disk only for development                                                                                                                         |
| `INSTAGRAM_USER_ID`, `INSTAGRAM_ACCESS_TOKEN`, `INSTAGRAM_API_VERSION`, `INSTAGRAM_PUBLISHING_ENABLED`                                      | for publishing       | Phase 13. Server-only. Publishing calls happen only when the last is `true`                                                                                                                     |
| `MEDIA_ALLOWED_ORIGINS`                                                                                                                     | optional             | Extra CSP media origins (e.g. Blob storage for admin reel previews)                                                                                                                             |

`NEXT_PUBLIC_*` values are baked in at build time, so redeploy after changing them.

## 3. First production deployment

1. Create the managed database. Copy its connection string into `DATABASE_URL`.
2. Import the Git repository in Vercel. The framework is detected as Next.js; the build command is `npm run build` (it runs `prisma generate`).
3. Set the variables from section 2 for **Production** (and Preview, with a separate database).
4. Apply migrations from a trusted machine or a CI step, never from the build:
   ```bash
   DATABASE_URL="<production url>" npx prisma migrate deploy --config prisma/config.ts
   ```
5. Seed the admin once: `DATABASE_URL=… ADMIN_EMAIL=… ADMIN_PASSWORD=… npm run db:seed`, then delete `ADMIN_PASSWORD`.
6. Deploy. Check `GET /api/health/ready`: 200 `{"status":"ready"}` or 503 `{"status":"not_ready"}`. With `Authorization: Bearer $CRON_SECRET` it also returns reason codes such as `config_database_url_missing`, `config_hmac_secret_invalid`, `db_unreachable` or `migrations_pending`, and the same codes are always in the logs. Then check `GET /api/health`, `/`, `/spin` (play one character), `/leaderboards`, `/admin/login`.
7. Check the response headers: CSP, HSTS (https only), no `X-Powered-By`.
8. Vercel Cron reads `vercel.json` (daily at 03:17 UTC) and calls `/api/cron/cleanup` with `CRON_SECRET`.

## 4. Domain, DNS and HTTPS

- Add the domain in Vercel → Domains and set the DNS records Vercel shows (A/ALIAS or CNAME). Vercel provisions TLS automatically.
- Set `NEXT_PUBLIC_SITE_URL` to the final `https://` origin and redeploy.
- HSTS is sent with `max-age=63072000; includeSubDomains`. Only add `preload` after confirming every subdomain is HTTPS.

## 5. Database migrations and rollback

- **Forward only.** Migrations in `prisma/migrations/` are applied with `migrate deploy`. Each one so far is additive (new tables, columns, enum values), except `20261011000000_character_id_collation`; see the runbook notes.
- **Before each production migration:** take a manual snapshot (provider console).
- **Application rollback:** in Vercel → Deployments, promote the previous deployment. Because migrations are additive, the previous build keeps working with the newer schema.
- **Schema rollback:** restore the pre-migration snapshot into a new database, verify it, then switch `DATABASE_URL`. Never run `prisma migrate reset` against production.
- An enum value (`ANTIHERO`) can't be removed with a simple down-migration; rolling back rules v2 means restoring the snapshot.

## 6. Logging, monitoring and backups

- **Logs:** Vercel → Logs. Server logs contain event names and redacted messages only (no emails, IPs or tokens; ADR-029).
- **Error monitoring:** not integrated. Recommended: Sentry (Vercel Marketplace) with PII scrubbing; add it to the privacy policy as a processor.
- **Backups:** the provider's daily backups with point-in-time recovery (≥ 7 days). Restore drill: see `OPERATIONS_RUNBOOK.md`.

## 7. Optional integrations

- **Upstash:** create a Redis database in the Vercel Marketplace; set both variables.
- **SMTP:** set all six variables; send a test message from `/contact`.
- **UPI:** set both variables only after verifying the UPI ID belongs to the operator.
- **Ads:** only after network approval; set all four `NEXT_PUBLIC_AD_*` variables and `ADS_ALLOWED_ORIGINS`; update the cookie and privacy policies with the network.
- **Reels** (Phase 12): connect a Vercel Blob store to the project (this sets `BLOB_READ_WRITE_TOKEN`) and set `REEL_STORAGE=blob` for Production. Add the Blob store origin (`https://<store>.public.blob.vercel-storage.com`) to `MEDIA_ALLOWED_ORIGINS` for admin previews. Run the render worker on a separate host with the same `DATABASE_URL`, `REEL_STORAGE` and token (see `OPERATIONS_RUNBOOK.md`). Without a worker, reel requests stay queued; nothing else is affected.
- **Instagram** (Phase 13; nothing is published until every step below is done):
  1. Convert the operator's Instagram account to a professional (Business or Creator) account.
  2. In Meta for Developers, create an app with the **Instagram API with Instagram Login** product. Request only `instagram_business_basic` and `instagram_business_content_publish`, and complete App Review / Business Verification as Meta requires.
  3. Generate a long-lived Instagram User access token for that account. Set `INSTAGRAM_USER_ID` and `INSTAGRAM_ACCESS_TOKEN` (Production, encrypted env vars). Keep `INSTAGRAM_PUBLISHING_ENABLED=false` at first.
  4. Redeploy. Run **Check credentials** (`POST /api/admin/publishing/check-credentials`).
  5. Set `INSTAGRAM_PUBLISHING_ENABLED=true` on the deployment and on the worker host. Approve one reel and watch it publish (`docs/phase-reports/PHASE_13_PUBLISHING.md`, manual steps).
  6. Only then consider `AUTO_PUBLISH`.
