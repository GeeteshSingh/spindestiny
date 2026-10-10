# Owner analytics

> Added 2026-10-11 (ADR-035). **Off by default.** Turn it on only after you approve the privacy disclosure (§5).

## 1. What it is

`/admin/analytics` is a private page, visible only to a signed-in admin. It shows where visitors come from and how they use the game.

It is first-party:

- no analytics vendor, account or third-party script;
- no cookies or other browser storage;
- no visitor identifier;
- aggregate daily counts only.

### Why not Cloudflare Web Analytics?

|                                           | Cloudflare Web Analytics                        | First-party (chosen)                     |
| ----------------------------------------- | ----------------------------------------------- | ---------------------------------------- |
| Accounts                                  | You would need to create one and add its beacon | None                                     |
| Vendors                                   | A second one                                    | None new                                 |
| Connects traffic to spins and completions | No                                              | Yes, using the server's own game records |

## 2. Metrics

| Metric                                      | Source                                                                                                 | Exact or estimate                                                                                                                                                                          |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Page views (daily / 7 / 30 / 90 / 365 days) | Beacon → daily counters                                                                                | Exact count of beacons received. Undercounts: blocked JavaScript, Do Not Track / GPC, bots excluded                                                                                        |
| **Visits**                                  | Page views that started a visit: the first page of a page load, arriving from another site or directly | **Estimate.** No visitor is tracked, so a person who comes twice is 2 visits, and a full reload from an internal page doesn't count as one. There is **no unique-visitor count** by design |
| Spins started                               | `GenerationSession` rows (server-authoritative; retries and resumes never add one)                     | Exact. Unfinished sessions are deleted about 37 days after they start, so for older days only finished ones remain (the page says so)                                                      |
| Characters completed                        | `Character.completedAt` (server-authoritative)                                                         | Exact                                                                                                                                                                                      |
| Shares                                      | Share button: share sheet completed or link copied (browser-reported)                                  | Estimate (lower bound)                                                                                                                                                                     |
| Character page views / opened from outside  | Page views of `/characters/:id`; "from outside" = visit entries (mostly shared links)                  | As page views / visits                                                                                                                                                                     |
| Countries                                   | Platform header (`x-vercel-ip-country` on Vercel), country code only                                   | "Unknown" locally or on hosts without a trusted header                                                                                                                                     |
| Referring sites                             | Referrer domain only (never path or query)                                                             | "Direct or unknown" when the browser sends none (apps, bookmarks, privacy settings)                                                                                                        |
| Landing pages, top pages                    | Canonical routes; every character collapses to `/characters/:id`                                       | —                                                                                                                                                                                          |
| Devices                                     | Mobile / tablet / desktop from the user agent (only the category is kept)                              | Approximate                                                                                                                                                                                |
| Campaigns                                   | `utm_source`, `utm_medium`, `utm_campaign` on the landing URL (short tokens only)                      | Only when you tag links                                                                                                                                                                    |
| Channels                                    | Visits, spins and completions by source (UTM source, else referring site, else direct)                 | Visits are estimates; spins and completions are exact                                                                                                                                      |
| Funnel                                      | Visits → spins → completions → shares → character pages opened from outside                            | Each step counted on its own (not a per-person funnel)                                                                                                                                     |

**Not available, by design:**

- unique visitors;
- returning visitors;
- time on page;
- per-visitor paths;
- city or precise location;
- session replay.

## 3. How it works

```mermaid
flowchart LR
  B["AnalyticsBeacon<br/>(client, page views)"] -->|"POST /api/analytics/collect<br/>(always 204)"| C["AnalyticsDaily<br/>day × dimension × key → views, entries"]
  S["spin-api start<br/>X-SD-Attribution header"] --> G["GenerationSession<br/>source / medium / campaign / country"]
  C --> R["analyticsReport"]
  G --> R
  R --> P["/admin/analytics<br/>(server-rendered, requireAdmin)"]
```

- **Collector** (`src/lib/analytics/collector.ts`). It records nothing when any of these apply:
  - analytics is disabled;
  - the request is cross-site or has no Origin;
  - Do Not Track or GPC is set;
  - the visitor is a bot;
  - the body is invalid or over 2 KB;
  - the path is an admin or API path;
  - the rate limit is hit (120 per minute per keyed IP hash, which is never stored).

  Each open-ended dimension (referrer, source, UTM) is capped at 200 distinct values per day; the rest count as "(other)". Errors are logged and swallowed, and the answer is always `204`.

- **Attribution.** The landing referrer and UTM tags are kept in browser memory for the current page load only. The session-start request sends them in a header; the server sanitises them and stores them only when analytics is enabled and the visitor hasn't opted out. They never affect the game, and junk is dropped.
- **Report** (`src/lib/analytics/report.ts`). It is read only by the admin page; there is no API route for it. A unit test enforces that.

## 4. Configuration

| Variable                   | Default     | Meaning                                                                                                                                                                                         |
| -------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ANALYTICS_ENABLED`        | unset (off) | `true` turns on collection, the beacon and the policy disclosure. Static pages read it at build time, so **redeploy** after changing it                                                         |
| `ANALYTICS_COUNTRY_HEADER` | unset       | Header name to trust for the country, e.g. `cf-ipcountry` behind Cloudflare. On Vercel (`VERCEL=1`) `x-vercel-ip-country` is used automatically. Never set this to a header a client can supply |
| `ANALYTICS_RETENTION_DAYS` | 400         | 30–800. Daily counters and session attribution older than this are removed by the daily cleanup cron, which runs even when analytics is off                                                     |

**To disable:** unset `ANALYTICS_ENABLED` (or set anything other than `true`) and redeploy. Collected totals stay until retention removes them. To delete them sooner, ask for a one-off cleanup.

## 5. Privacy and retention decisions

**Stored:**

- daily totals per page, referring domain, source, UTM tags, country code and device category;
- per game session: source, medium, campaign and country.

**Never stored:**

- IP address or user agent;
- cookies, visitor ids, hashes or fingerprints;
- referrer paths or queries;
- form contents.

**Opting out:** Do Not Track and Global Privacy Control are honoured, so nothing is counted for those visitors.

**Retention:** about 13 months (400 days), then deleted (counters) or cleared (session attribution).

**Disclosure:** when enabled, the privacy and cookie policies describe this automatically (draft text).

**Consent:**

- No cookie or device storage is used, so no consent banner is added. Whether that is sufficient under the DPDP Act (and the GDPR / ePrivacy rules, if you target the EU) is a **legal question for counsel**. It is not claimed here.
- Until you decide, keep `ANALYTICS_ENABLED` unset.

## 6. Owner guide: using it for organic reach

1. **Tag the links you post.** Examples:
   - `https://<site>/?utm_source=instagram&utm_medium=bio`
   - `…/?utm_source=reddit&utm_medium=post&utm_campaign=launch-week`

   Use short lowercase words; anything else is dropped.

2. **Each week, open Analytics → Last 7 days** and look at **Channels**:
   - **Visits** show which places send people.
   - **Spins per visit** shows which people actually play.
   - **Completed** shows who finishes.

   Put effort into channels with good spins per visit, not just many visits.

3. **Landing pages:** if many visits land on a character page but few spin, make the "Spin your own" path from character pages more prominent.
4. **Shares and "character pages opened from outside"** show whether finished characters travel. If shares rise but outside opens don't, the shared link isn't compelling.
5. **Countries** (on Vercel) show where to time your posts.
6. **Trust the trend more than any single day.** Numbers undercount people who block scripts or opt out of tracking.

## 7. Testing

**Automated:**

- `tests/unit/analytics/*`: normalisation, configuration, browser module (no storage writes), page view, accessibility, policy disclosure, and static authorisation guarantees.
- `tests/integration/analytics.test.ts`: collection rules, caps, rate limit, failure safety, attribution on and off, no double counting, report, date ranges, missing country, retention, DB constraints.

**Manually, on `spindestiny_local_test`** (never the original `spindestiny` database):

1. Apply the new migration to that database only:

   ```bash
   DATABASE_URL="postgresql://spindestiny:<password>@127.0.0.1:5434/spindestiny_local_test" \
     npx prisma migrate deploy --config prisma/config.ts
   ```

2. Start the app against it with analytics on and a test country header:

   ```bash
   DATABASE_URL="…/spindestiny_local_test" ANALYTICS_ENABLED=true ANALYTICS_COUNTRY_HEADER=x-test-country npm run dev
   ```

   Browsers don't send `x-test-country`, so country shows "Unknown" locally. That is expected.

3. In your browser:
   - open `/?utm_source=test&utm_campaign=qa`;
   - go to `/spin` and finish a character;
   - share it.
4. Sign in to `/admin` → **Analytics** → Last 7 days.

Acceptance criteria:

- a visit from `test`;
- page views for `/` and `/spin`;
- 1 spin started and 1 completed under channel `test`;
- 1 share;
- device "desktop" (or "mobile" on your phone);
- the privacy policy shows the analytics paragraph;
- with Do Not Track on, nothing new is counted;
- signed out, `/admin/analytics` redirects to sign-in.
