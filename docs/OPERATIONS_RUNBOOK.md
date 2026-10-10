# SpinDestiny — Operations Runbook

> Status: completed in Phase 11 (2026-10-10). Procedures are written for the Vercel + managed Postgres target and haven't been exercised in production yet.

## Environment variable rotation

- **`APP_HMAC_SECRET`:** set the new value in Vercel and redeploy. Unfinished sessions can no longer be resumed (cookies no longer match); completed characters are unaffected. IP hashes in rate-limit windows reset.
- **`CRON_SECRET`:** set a new value and redeploy. Vercel Cron uses the new value automatically.
- **SMTP, Upstash and Blob tokens:** rotate at the provider, update Vercel, and redeploy.
- **Admin passwords:** `npm run db:seed` with the new `ADMIN_PASSWORD` against production, then remove the variable.

## Database migrations

1. Take a manual snapshot.
2. `DATABASE_URL=<prod> npx prisma migrate status --config prisma/config.ts` (review the pending list).
3. `DATABASE_URL=<prod> npx prisma migrate deploy --config prisma/config.ts`.
4. Deploy the matching application build.
5. Smoke test `/api/health`, `/spin` and `/leaderboards`.

## Rollback

- **Application:** Vercel → Deployments → promote the previous deployment. All migrations so far are additive, so older builds keep working.
- **Data or schema:** restore the snapshot into a new database, verify it, then switch `DATABASE_URL`. Never run `migrate reset` in production.

## Log access and error monitoring

- **Logs:** Vercel → Logs (filter by event names, e.g. `api_error`, `admin_api_error`, `forms_api_error`, `cron_cleanup_failed`). Messages are redacted (ADR-029).
- **Error monitoring:** not integrated. If Sentry is added, enable PII scrubbing and list it in the privacy policy.

## Privacy requests

- Requests arrive via the contact form (topic "Data request") or the support email.
- **Characters:** they contain no personal data. To remove a public character, hide it in `/admin/characters` (audited).
- **Contact messages:** these live in the operator's mailbox only; delete them there.
- **Consent records:** these hold no identifiers and can't be linked to a person.
- **Response time:** set by the operator with counsel (DPDP timelines).

## Ad network configuration

Only after publisher approval:

1. Set `NEXT_PUBLIC_ADS_ENABLED=true`, `NEXT_PUBLIC_AD_SCRIPT_URL`, `NEXT_PUBLIC_AD_CLIENT`, `NEXT_PUBLIC_AD_SLOT_ID` and `ADS_ALLOWED_ORIGINS`.
2. Add the network to the cookie inventory and privacy policy.
3. Redeploy. The consent banner appears automatically.

To disable: set `NEXT_PUBLIC_ADS_ENABLED=false` and redeploy.

## UPI donation configuration

1. Verify that the UPI ID belongs to the operator (send yourself ₹1).
2. Set `UPI_ID` and `UPI_RECIPIENT_NAME`, then redeploy.
3. An invalid value hides the section and shows up on `/admin`.

To disable: clear either variable.

## Retention cleanup

- **Schedule:** Vercel Cron runs `/api/cron/cleanup` daily at 03:17 UTC (`vercel.json`), authorised by `CRON_SECRET`.
- **Manual run:** `curl -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/cleanup`, or `npm run db:cleanup` with `DATABASE_URL`.

## Reel render worker (Phase 12, ADR-031)

- **Run:** `npm run reel:worker` (polls) or `npm run reel:worker -- --once` (one job; for cron-style schedulers). Use any host with Node.js 22+, about 2 GB of free RAM and network access, not Vercel functions. The first run downloads Remotion's headless Chrome.
- **Env:** `DATABASE_URL`, `REEL_STORAGE=blob`, `BLOB_READ_WRITE_TOKEN`, and `NEXT_PUBLIC_SITE_URL` (the closing card shows its host; set it when queueing).
- **Health:** `/admin` → reel counts by status. Logs: `reel_worker_step` (one per job), `reel_render_error`, `reel_render_failed` (redacted reason, attempt, final).
- **Stuck jobs:** a crashed worker's job is taken over after its 10-minute lease. After 3 failed attempts a job stays `FAILED`; fix the cause, then retry it (audited).
- **Stopping:** stop the worker; jobs stay queued and the website is unaffected. Cancel a job via `POST /api/admin/reels/{id}/cancel`.
- **Retention:** the daily cron deletes unpublished videos 30 days after rendering and hidden characters' videos at the next run. If storage is unreachable, the rows stay and the next run tries again (`reel_cleanup_storage_errors`).
- **Remotion licence:** the free tier covers individuals and companies of up to 3 employees. Buy a company licence before the operator grows beyond that.

## Disabling automatic publishing (Phases 12–14)

Fastest first; all take effect at the publisher's next step (seconds):

1. **Pause:** `POST /api/admin/publishing/pause` (or the button in `/admin/reels`). It stops every Instagram call; resume when ready. Audited.
2. **Mode:** switch to `APPROVAL_REQUIRED` or `MANUAL` in the settings. Audited.
3. **Environment:** set `INSTAGRAM_PUBLISHING_ENABLED=false` (or remove the token) on the deployment and the worker host, then redeploy/restart.

A container that was created but not published expires on Instagram's side after 24 hours; nothing goes live without `media_publish`.

## Reel assets (Phase 15)

- `npm run assets:check` verifies every reel asset against `src/config/asset-manifest.ts`. The worker runs it at start and refuses to render on failure (`asset_check_failed` logs).
- **Regenerated sound effects** (`npm run reel:sfx`) produce identical files. Any intentional change needs a new hash and approval in the manifest.

## Reel dashboard (Phase 14)

`/admin/reels` shows the following, and every button there is audited:

- whether publishing is active, and why not;
- the review queue, with video, caption and reaction text;
- failed renders with their last error;
- the publication history with Instagram links;
- candidates and recent sessions;
- all settings.

Use it before touching the database. Reaction threshold changes affect only reels requested afterwards.

## Instagram publishing (Phase 13, ADR-032)

- **Token lifetime:** long-lived tokens last 60 days. Refresh before then with Meta's documented endpoint, `GET https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=<current token>`. Run it from a trusted machine and keep it out of shared shells, logs and tickets. Replace `INSTAGRAM_ACCESS_TOKEN` and redeploy, then run **Check credentials**. Put a calendar reminder at 50 days.
- **Paused automatically:** an expired or invalid token, or a permission/account restriction, pauses publishing (`pausedReason` starts with `instagram_auth` or `instagram_permission`). Fix the cause, check credentials, then resume. The interrupted publication carries on from where it stopped.
- **Rate limits:** Instagram allows 100 API posts per 24 h; our daily limit is at most 25. On a limit error, the publication waits (1 h, or 6 h for the daily limit).
- **Failed publications:** see `lastError`. Fix the cause, then retry (audited). A retry starts a fresh container.
- **Logs:** `publish_step` (worker), `publish_instagram_error` (stage, kind, code: no token or message bodies), `publish_recorded_after_lease_loss`.

## Backups and recovery (Phase 8 baseline; completed in Phase 11)

- **Backups:** use the managed PostgreSQL provider's automated daily backups with point-in-time recovery (minimum 7 days). Before any migration in production, take a manual snapshot.
- **Restore drill:** restore the latest backup into a new, throwaway database, run `npx prisma migrate status --config prisma/config.ts`, and check row counts for `Character`, `GenerationSession` and `AuditEvent`. Never restore over the live database without a fresh snapshot.
- **Never** run `prisma migrate reset` or `db:reset` against production.

## Incident response (baseline)

1. **Contain:** revoke admin sessions (`UPDATE "AdminSession" SET "revokedAt" = now()`), rotate `APP_HMAC_SECRET` (this signs everyone out of unfinished sessions; completed characters are unaffected), and disable affected admins.
2. **Assess:** check `AuditEvent` and the hosting logs. Logs contain no emails, IPs or tokens by design.
3. **Notify:** the operator and counsel decide on notification duties (DPDP Act and others; see `LEGAL_COMPLIANCE_CHECKLIST.md`).
4. **Record:** what happened, when, what was affected, and the fix.

## Admin accounts (Phase 6)

- **Create or reset:** set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (≥ 12 characters, not the example placeholder) in the environment and run `npm run db:seed`. It touches only `AdminUser`, resets the password and clears any lockout. Remove `ADMIN_PASSWORD` from the environment afterwards.
- **Locked out:** 5 wrong passwords lock the account for 15 minutes; re-running the seed clears it.
- **Disable an admin:** set `"AdminUser"."disabledAt"` (SQL); their sessions stop working immediately.
- **Sign everyone out:** set `"revokedAt"` on all `"AdminSession"` rows.
- **Audit log:** `/admin/audit` (latest 100) or SQL on `"AuditEvent"`. It is insert-only; do not try to edit it.

## Migration notes (recorded as they arise)

### `20261011000000_character_id_collation` on a populated database

`ALTER TABLE "Character" ALTER COLUMN "id" SET DATA TYPE TEXT COLLATE "C"` (ADR-021).

Measured on PostgreSQL 16 with 500,000 rows (local container, 2026-10-11):

| Effect                | Observed                                                                                                                                                                                       |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Table heap rewritten? | **No.** `pg_class.relfilenode` of `"Character"` unchanged (text → text, same bytes).                                                                                                           |
| Indexes rebuilt?      | **Yes.** Measured: `Character_pkey` and `character_board_all` got new relfilenodes. `character_board_side` also contains `id` and is rebuilt the same way (not in the measured scratch table). |
| Lock                  | `ACCESS EXCLUSIVE` on `"Character"` for the whole statement: blocks **all** reads and writes, including leaderboards.                                                                          |
| Duration              | ~1.15 s for 500k rows on a developer machine. Scales with rows × indexes; measure on a production-sized copy.                                                                                  |

Guidance:

- Today the migration runs before launch on an empty table, so none of this matters yet. It is recorded because the same pattern (changing an indexed column's collation or type) will recur.
- On a populated production table: run in a maintenance window, set `lock_timeout` (e.g. `SET lock_timeout = '5s'`) so the migration fails instead of queueing behind long transactions and blocking every later query, and take a backup first.
- There is no online (`CONCURRENTLY`) path for changing a primary key's collation in place. The low-lock alternative is: add a new `C`-collated column, backfill in batches, build new indexes with `CREATE INDEX CONCURRENTLY`, then swap the primary key in a short transaction. Only worth it if the measured lock time on production data is unacceptable.
- Rollback is the reverse `ALTER … COLLATE "default"`, with the same locking cost, and would break the ADR-021 ordering contract. Prefer rolling forward.

### Timestamps (ADR-022)

All timestamp columns are `timestamp(3)` (no time zone) holding **UTC** at millisecond precision. Postgres rounds sub-millisecond input to the nearest millisecond (`.0005` → `.001`), so the application sets `createdAt`/`expiresAt`/`completedAt` itself from a JavaScript `Date` (already millisecond-precise) instead of relying on database `now()`.

Do not write these columns through a raw `pg` client from a server whose process time zone isn't UTC: node-postgres sends a `Date` as local wall-clock time, which a timezone-less column stores verbatim (observed: `00:00:00.123Z` stored as `05:30:00.123` from an IST machine). Prisma always reads and writes these columns as UTC. Application code uses Prisma only. Integration tests run with `TZ=Asia/Kolkata` on purpose to catch time zone bugs.

## Sessions (Phase 3)

- **Secret:** `APP_HMAC_SECRET` (≥ 32 chars) is required in production; the API returns 500 and logs `api_config_error` without it. Rotating it invalidates every session cookie: unfinished sessions can no longer be resumed (completed characters are unaffected).
- **Retention job:** `npm run db:cleanup` marks sessions past 7 days as expired and deletes expired, unfinished sessions (with their characters) 30 days after expiry. Prints `{"event":"session_cleanup","expired":N,"deleted":N}`. Run daily once deployed (scheduling: Phase 11). Never deletes completed characters.
- **Rate limits:** tune with `RATE_LIMIT_*` variables (ADR-018). Watch for `rate_limit_store_error` in logs (Upstash failures; requests are allowed while it fails). Admission uses a Lua `EVAL` on Upstash: confirm scripting works on the provisioned database before launch (it has only been verified against Redis 7 in tests).
- **Logs:** API errors log `api_error` with the route and message only — never tokens, cookies, idempotency keys or IPs.
