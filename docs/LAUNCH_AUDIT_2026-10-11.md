# Launch Audit: live error, content and readiness (2026-10-11)

> Local changes only: nothing committed, pushed or deployed. No Vercel, Neon, DNS or GitHub setting was changed, and no database was migrated or reset. Evidence was gathered with read-only `GET` requests to the live site, plus local reproductions on throwaway databases.

## 1. Live character-generation failure

**Symptom:** `/spin` shows "Something went wrong on our side". The client shows that message for any HTTP 5xx from the game API.

**Evidence** (read-only, from `https://spindestiny.vercel.app`; `spindestiny.qd.je` doesn't resolve yet):

| Request                                 | Live result                              | Meaning                                                                                                                                                   |
| --------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/health`                       | 200                                      | The deployment serves requests                                                                                                                            |
| `GET /api/sessions/current` (no cookie) | **500**                                  | This path builds the server configuration (`loadServerConfig`, then `getDb`) **without querying the database**. A 500 here is a **configuration failure** |
| `GET /api/leaderboards`                 | 500                                      | Same configuration step, then a database read                                                                                                             |
| `/leaderboards` page                    | "The leaderboard couldn't be loaded"     | The page reads the database **directly** (no HMAC needed), so **database access also fails**                                                              |
| Home page                               | "Featured characters couldn't be loaded" | Same                                                                                                                                                      |
| Response header `x-vercel-id`           | `…::iad1::…`                             | Functions run in Vercel's US East region                                                                                                                  |

**Local reproduction** (production build, `next start`, throwaway databases):

| Case                                       | `/api/health/ready`                                         | `sessions/current` | Leaderboards API | Start session |
| ------------------------------------------ | ----------------------------------------------------------- | ------------------ | ---------------- | ------------- |
| A: no `DATABASE_URL`, no `APP_HMAC_SECRET` | `config_hmac_secret_invalid`, `config_database_url_missing` | **500**            | 500              | 500           |
| B: secret set, database **not migrated**   | `migrations_pending`                                        | **404**            | 500              | 500           |
| C: secret set, migrated database           | `ready`                                                     | 404                | 200              | 201           |

**Status: root cause UNCONFIRMED.** The observations show that the live request fails while `getApi()` is building its dependencies, before any database query. They also show that the public pages fail to read the database. They don't show _why_: `getApi()` both loads the configuration and constructs the Prisma client, so a failure in either looks the same from outside.

**Hypotheses, none confirmed:**

1. `DATABASE_URL` isn't available to the Production environment (for example, scoped to Preview only). This alone would explain every symptom.
2. `APP_HMAC_SECRET` is missing or shorter than 32 characters in Production, **and** separately the database is unreachable, refuses the credentials, or isn't migrated.
3. The Prisma client fails to load or run in Vercel's functions (for example, generated-client or query-compiler files missing from the deployed bundle), even with correct variables. My local production build traced these files correctly, but Vercel's build hasn't been inspected.
4. An optional setting is present but invalid: only one of the Upstash pair, a malformed Upstash URL, or a non-numeric `RATE_LIMIT_*`. Any of these fails configuration loading.

**Evidence that would confirm the cause** (none of it gathered yet):

- **Vercel runtime logs** for a failing request: the `api_config_error` or `page_error` entry, with its message and (after these changes) its `reason` code. Messages name variables, never values.
- **After these changes are deployed:** `GET /api/health/ready` with `Authorization: Bearer <CRON_SECRET>` returns the `{config, database, migrations}` reason codes. Without the header it returns only `ready` or `not_ready`. A Prisma loading failure would show as `database: "unknown"`, with the details in the logs.
- **The Vercel project's Environment Variables page:** which variables have the **Production** box ticked (names only).

**Also required regardless:**

- **Migrations:** only the Neon **preview** branch was to be migrated, and that hasn't run yet either. The **production** branch has no tables until migrations are applied there (§9 step 3).

**Code changes made for diagnosis and safer errors:**

- **Typed configuration errors** with stable reason codes: `config_database_url_missing`, `config_hmac_secret_invalid`, `config_upstash_incomplete`, `config_invalid`. They name variables, never values.
- **Database failure codes** from Prisma 7: `db_unreachable`, `db_auth_failed`, `db_schema_missing` (including raw-query `P2010` driver-adapter causes).
- **Reason codes in the logs** of every API, admin, page and cron failure (`reason: '…'`). This was verified locally: no secret or password appeared in any server log.
- **`GET /api/health/ready`:** publicly only `{"status":"ready"}` (200) or `{"status":"not_ready"}` (503), uncached. Reason codes are returned only with the existing cron credential (`Authorization: Bearer $CRON_SECRET`), and are always logged. It runs one small query with a cleared timeout, shares one in-flight check per instance and caches results for 10 seconds.
- **A clearer player message** for server errors, saying that revealed results are saved and suggesting a retry.

## 2. Unfinished pages and placeholders found

| Location                                   | Finding                                                                                                     | Type                    | Status                                                                                                                                                                 |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Privacy, Terms, Cookies, Refunds           | "Draft, pending legal review … isn't in effect" banner                                                      | Legal decision          | **Replaced:** effective date plus an honest "hasn't had an independent legal review yet" note (removable via `POLICY_LEGAL_REVIEW_COMPLETED=true` after a real review) |
| All pages with operator facts              | "not yet published (required before launch)"                                                                | Missing operator detail | **Reworded** to "to be confirmed"; values come from env (§5)                                                                                                           |
| Footer                                     | "SpinDestiny is in development. Operator details will be published here before launch."                     | Incomplete copy         | **Replaced:** "run by {operator}. Questions or problems: {email}", or a contact-page link                                                                              |
| Home                                       | "the odds will be published"                                                                                | Incomplete copy         | **Fixed:** "every odd is published"                                                                                                                                    |
| How it works                               | "exact formula … odds will be published when the generator goes live"; "still being built … pages are next" | Out of date             | **Rewritten:** real odds, bands, tiers, score formula and rarity table, all **computed from the rules the server uses**                                                |
| Terms                                      | Age "pending legal review"                                                                                  | Legal decision          | **13+** stated as the product rule (your decision). No age verification and no parental-consent mechanism, and the pages say so. DPDP question in §6                   |
| Terms, About                               | Implied ads and UPI support                                                                                 | Unimplemented feature   | **Conditional:** "no ads; no payments or contributions" unless configured                                                                                              |
| Privacy                                    | Unconditional "deleted 30 days later"                                                                       | Unverified claim        | **Conditional** on `CRON_SECRET` (the clean-up runs only then)                                                                                                         |
| Privacy                                    | Grievance officer shown as missing                                                                          | Legal decision          | Shown only when configured; otherwise complaints go to the support email                                                                                               |
| Accessibility                              | "tested at 320–1440 px", "checks against every page", "every page keyboard-navigable"                       | Unverified claims       | **Softened** to what's actually been done; manual review gaps stated                                                                                                   |
| Your data (`/account`)                     | "No settings to change yet"; no request process                                                             | Incomplete              | **Rewritten:** what's held, how to request access, correction or removal, and what deletion means (manual)                                                             |
| Contact                                    | "required before launch" fallback                                                                           | Incomplete copy         | Neutral wording; grievance line shown only when configured                                                                                                             |
| Social metadata                            | No share image for non-character pages; no Twitter card                                                     | Missing                 | **Added** a default `opengraph-image` and `summary_large_image`                                                                                                        |
| `character-crest.tsx`, `reel-reactions.ts` | "placeholder" in code comments                                                                              | Not user-visible        | No change needed                                                                                                                                                       |

## 3. Data inventory (verified against code)

| Data                                                                                                               | Personal?                | Stored where                               | Retention (actual behaviour)                                                                                                | Access                                      | Disclosed                |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------ | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ------------------------ |
| Characters (name, alignment, stats, traits, score, rarity, Antihero path)                                          | No                       | Neon (`Character`)                         | Finished: kept indefinitely. Unfinished: deleted 30 days after expiry **only if the daily cron runs** (needs `CRON_SECRET`) | Public when finished and not hidden; admins | Yes                      |
| Spin events (reveal log)                                                                                           | No                       | Neon (`SpinEvent`)                         | Deleted with unfinished sessions; kept with finished characters                                                             | Admins (diagnostics)                        | Yes (new line)           |
| Game session (token hash, idempotency-key hash, revealed list, timestamps; source/country only if analytics is on) | Pseudonymous             | Neon (`GenerationSession`)                 | As characters                                                                                                               | Server only                                 | Yes                      |
| `sd_session` cookie                                                                                                | Pseudonymous             | Browser                                    | Expires with the session (7 days); HttpOnly, SameSite=Lax, Secure in production                                             | Visitor's browser                           | Cookie policy            |
| `sd_admin` cookie and admin sessions                                                                               | Yes (moderators)         | Browser + `AdminSession`                   | 8 h; sessions not purged automatically                                                                                      | Admins                                      | Yes                      |
| Admin accounts (email, scrypt hash)                                                                                | Yes (moderators)         | `AdminUser`                                | Until removed manually                                                                                                      | Admins                                      | Yes                      |
| Audit log                                                                                                          | Admin ids only           | `AuditEvent` (insert-only)                 | Kept indefinitely                                                                                                           | Admins                                      | Yes                      |
| Reports (character + reason)                                                                                       | No                       | `ModerationReport`                         | Kept indefinitely                                                                                                           | Admins                                      | Yes                      |
| Rate-limit counters (keyed IP hash)                                                                                | Pseudonymous             | Memory, or Upstash if configured           | ≤ 1 hour                                                                                                                    | Server only                                 | Yes                      |
| `sd_consent` cookie and `ConsentRecord`                                                                            | No identifier            | Browser (365 days) + Neon                  | **Only when ads are enabled (off)**; records not purged automatically                                                       | —                                           | Yes (conditional)        |
| `sd-sound` (localStorage)                                                                                          | No                       | Browser only                               | Until cleared                                                                                                               | Visitor                                     | Yes                      |
| Contact messages                                                                                                   | Yes                      | Email only, never the DB                   | Mailbox. **Form disabled** (no SMTP)                                                                                        | Operator                                    | Yes (conditional)        |
| Analytics counters                                                                                                 | No identifiers           | `AnalyticsDaily`                           | 400 days. **Off**                                                                                                           | Admins                                      | Yes (conditional)        |
| Reels and publications                                                                                             | No (character data only) | `ReelRender`, `Publication`; video storage | Video 30 days unless published. **Feature not active**                                                                      | Admins                                      | Terms (social featuring) |
| Hosting request logs                                                                                               | Yes (IP, user agent)     | Vercel                                     | Vercel's retention (Hobby: runtime logs about 1 h)                                                                          | Operator                                    | Yes                      |

**Third parties:**

- **In use:** Vercel (hosting) and Neon (database).
- **Optional, off:** Upstash, an SMTP provider, Vercel Blob and Meta.
- **Never present:** advertising or tracking scripts.

## 4. Content completed

- **Pages:** About, How it works (with real odds), Privacy, Terms, Your data, Contact, Accessibility (corrected), footer, home rules line, and the policy header used on all four policies.
- **Sharing:** a default social share image and a Twitter card.
- **Copy:** voice is playful on game copy and plain on legal, privacy and contact copy.

## 5. Operator and legal information

Each value goes in **Vercel → Settings → Environment Variables**, for **Production** (and Preview), followed by a **redeploy**: these pages are generated at build time. They are public facts, not secrets, but don't commit them to `.env.example`.

| Variable                                    | Your input (2026-10-11)                           | Status                                                                                                                |
| ------------------------------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `OPERATOR_NAME`                             | "Geetesh" (entity) / "Geetesh Singh" (known name) | **Decide which to publish.** Recommended: your full legal name, since you're operating as an individual               |
| `OPERATOR_ADDRESS`                          | "India"                                           | Usable, but **counsel to confirm** whether a fuller address is required (consumer-protection or IT-rules disclosures) |
| `SUPPORT_EMAIL`                             | `singh.geetesh1998@gmail.com`                     | Ready. Consider a dedicated address: it will be public and attract spam                                               |
| `GRIEVANCE_OFFICER_NAME`, `GRIEVANCE_EMAIL` | "verify applicability"                            | **Decision pending.** Until set, complaints route to the support email (stated on the page)                           |
| `GOVERNING_LAW`                             | —                                                 | **Missing:** e.g. "Laws of India; courts at <city>" (confirm with counsel)                                            |
| `POLICY_EFFECTIVE_DATE`                     | `2026-10-16`                                      | Ready                                                                                                                 |
| `UPI_ID`, `UPI_RECIPIENT_NAME`              | Donations only after legal and tax review         | **Leave unset** (donations stay hidden)                                                                               |
| `POLICY_LEGAL_REVIEW_COMPLETED`             | —                                                 | Leave unset until a qualified review is done                                                                          |
| Minimum age                                 | 13+                                               | Implemented in `src/config/site.ts`                                                                                   |

## 6. Legal matters needing qualified review

1. **DPDP Act 2023 and age (unresolved; for counsel).** The site states a 13+ rule, doesn't verify age, and has no parental-consent process. It does process some personal data: a session identifier, IP-derived rate-limit data (keyed hash, ≤ 1 hour), hosting logs and, if someone emails, their email address. Counsel to decide: is use by 13–17-year-olds acceptable without verifiable parental consent, given that the Act treats under-18s as children; should the minimum age be 18; or is a consent mechanism required? Nothing on the site claims compliance.
2. **Grievance officer applicability** (IT Rules 2021, DPDP), and whether an Indian contact address is required.
3. **Governing law and jurisdiction clause.**
4. **Data-subject request handling:** response times, verification, and whether manual deletion is sufficient.
5. **Donations:** tax treatment and UPI eligibility, before enabling.
6. **Featuring characters in social videos** (when Instagram is enabled).
7. **Trademark search** of the name lists and trait names, and of the "SpinDestiny" name and domain.

## 7. Incomplete or non-functional features

| Feature                                                | State                                           |
| ------------------------------------------------------ | ----------------------------------------------- |
| Production game on Vercel                              | **Broken** (configuration; §1)                  |
| Custom domain `spindestiny.qd.je`                      | DNS not resolving                               |
| Automatic retention clean-up                           | Works only with `CRON_SECRET` set in Production |
| Contact form                                           | Hidden (no SMTP); email link only               |
| Donations (UPI)                                        | Disabled by decision                            |
| Full deletion of a character on request                | Manual; admins can hide immediately             |
| Ads, Instagram publishing, reels rendering, analytics  | Off or deferred                                 |
| Admin MFA                                              | Not implemented                                 |
| Browser QA (mobile, keyboard, screen reader, contrast) | Not run (manual)                                |

## 8. Checks run (this audit)

| Check                                                          | Result                                                    |
| -------------------------------------------------------------- | --------------------------------------------------------- |
| Read-only probes of the live site (5 endpoints, 3 pages)       | §1 evidence                                               |
| `npm run format:check`, `npm run lint`, `npm run typecheck`    | Pass                                                      |
| `npx vitest run`                                               | **689/689** (53 files)                                    |
| `npm run test:integration` (throwaway DBs)                     | **220/220** (14 files)                                    |
| `npm run assets:check`; `npm audit --omit=dev`                 | Pass; 0                                                   |
| Isolated `next build`                                          | Pass (new routes `/api/health/ready`, `/opengraph-image`) |
| Local reproduction A, B, C (`next start`, throwaway DBs, curl) | §1 table; no secrets in logs; DBs dropped                 |
| Browser, Playwright, real email, uploads, deploys              | **Not run** (restrictions)                                |

## 9. Vercel and Neon steps (yours; nothing done by me)

**Variables, verified against the code:**

| Group                           | Variables                                                                                                                                                                          | What happens if missing or invalid                                                                                                                                                              |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Required at runtime**         | `DATABASE_URL` (Neon **production** branch, **pooled** string); `APP_HMAC_SECRET` (≥ 32 characters, different from Preview's)                                                      | The game API returns 500, and pages can't read the database                                                                                                                                     |
| **Recommended**                 | `NEXT_PUBLIC_SITE_URL` (e.g. `https://spindestiny.vercel.app` until the domain works)                                                                                              | The app runs, but page metadata (canonical URLs, social preview images) falls back to `http://localhost:3000`, breaking link previews; no HSTS. Build-time                                      |
| **Recommended**                 | `CRON_SECRET` (≥ 32 characters)                                                                                                                                                    | The app runs, but the daily retention clean-up never runs (the cron endpoints refuse every request), and detailed readiness codes aren't available                                              |
| **Required for launch content** | `OPERATOR_NAME`, `OPERATOR_ADDRESS`, `SUPPORT_EMAIL`, `GOVERNING_LAW`, `POLICY_EFFECTIVE_DATE`; `GRIEVANCE_OFFICER_NAME`/`GRIEVANCE_EMAIL` if applicable (§5, §6)                  | The app runs; pages show "to be confirmed". Build-time for the static policy pages                                                                                                              |
| **Optional**                    | `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` (both or neither); `RATE_LIMIT_NEW_SESSIONS_PER_HOUR`, `RATE_LIMIT_NEW_SESSIONS_PER_MINUTE`, `RATE_LIMIT_REVEALS_PER_MINUTE` | Fine if unset (per-instance limits, defaults 10, 3 and 60). **If set, they must be valid:** only one of the Upstash pair, a malformed URL, or a non-positive limit breaks configuration loading |
| **Not needed now**              | Analytics, ads, Instagram, donations/UPI, SMTP, reels and Blob variables, `POLICY_LEGAL_REVIEW_COMPLETED`                                                                          | Leave unset                                                                                                                                                                                     |

**Steps:**

1. **Vercel → Project spindestiny → Settings → Environment Variables:** confirm the two **required** variables exist with the **Production** box ticked. Then add the recommended and launch-content ones. Don't paste values into chat.
2. **Check the Neon production branch region** matches the functions (US East); otherwise expect slow requests.
3. **Migrate the Neon production branch** (needs your explicit go-ahead). Use the same guarded script, adapted to require typing `production`. I can prepare that variant on request.
4. **Redeploy Production** (Deployments → … → Redeploy). Environment changes only apply to new deployments.
5. **Verify:**
   - `GET /api/sessions/current` → 404 (not 500);
   - `GET /api/leaderboards?board=all` → 200;
   - after these code changes are deployed, `GET /api/health/ready` → `{"status":"ready"}`. Run it from your own terminal with the bearer header if you need the reason codes;
   - play one character.

## 10. Prioritised launch checklist

**Blockers:**

1. Confirm the live root cause (§1 evidence), then fix the Production variables and redeploy (§9 steps 1 and 4).
2. Migrate the Neon production branch (§9 step 3).
3. Review, commit and push these changes (your approval). Until then, `/api/health/ready` and the new content aren't live.
4. Operator decisions: `OPERATOR_NAME` and `GOVERNING_LAW`, then set the §5 variables.
5. Counsel review of §6 items 1–3.
6. Manual browser pass: spin flow, Antihero choice, character page, leaderboards, policies, on mobile and desktop.

**Important:**

- `CRON_SECRET` (so retention actually runs).
- DNS for `spindestiny.qd.je`, then update `NEXT_PUBLIC_SITE_URL`.
- Upstash rate limiting.
- Error monitoring.
- Bundle the OFL licence text.
- A dedicated support mailbox.

**After launch:**

- Contact form (SMTP).
- Analytics (after disclosure approval).
- Self-service deletion.
- Admin MFA.
- Reels and Instagram; ads (would require Vercel Pro).
