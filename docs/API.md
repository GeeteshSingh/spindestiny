# SpinDestiny — HTTP API (Phase 3)

All responses are JSON with `Cache-Control: no-store`. Errors use
`{ "error": { "code": "...", "message": "..." } }`. Request bodies are strict: unknown
fields (for example `score`, `strength`, `rarity`) are rejected with `400`. The server
never accepts scores, attributes or rarity from the client.

State-changing requests (`POST`) are rejected with `403 forbidden` when the browser marks
them cross-site (`Origin` not equal to the site's origin, or `Sec-Fetch-Site: cross-site`).
The session cookie is `sd_session`: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in
production, expiring with the session (7 days after start).

| Method | Path                                  | Purpose                                                 |
| ------ | ------------------------------------- | ------------------------------------------------------- |
| POST   | `/api/sessions`                       | Start a session, resume the open one, or replay a retry |
| GET    | `/api/sessions/current`               | Current session: revealed wheels only (resume)          |
| POST   | `/api/sessions/current/reveals`       | Reveal one wheel                                        |
| POST   | `/api/sessions/current/complete`      | Reveal every remaining wheel and complete               |
| POST   | `/api/sessions/current/antihero-path` | Record an Antihero's permanent choice and complete      |
| GET    | `/api/leaderboards`                   | Ranked, paginated leaderboard                           |
| GET    | `/api/characters/{id}`                | A completed, visible character                          |

## POST /api/sessions

Headers: `Idempotency-Key: <UUID>` (required). Body: none or `{}`.

| Situation                                                 | Status | `outcome`                                  |
| --------------------------------------------------------- | ------ | ------------------------------------------ |
| Cookie points to an open, unexpired session               | 200    | `resumed`                                  |
| Same `Idempotency-Key` already used (retry, double click) | 200    | `replayed`                                 |
| New session created                                       | 201    | `created`                                  |
| Too many new sessions from this IP                        | 429    | error `rate_limited`, `Retry-After` header |

The whole character is generated and stored at creation; the response contains no
results. Resumes and replays don't use rate-limit budget.

**The idempotency key is a secret.** The session cookie is derived from it (HMAC with a
server secret), so a retried request gets the same cookie even if the first response was
lost. Clients must generate it with `crypto.randomUUID()` per new session and keep it in
memory only (never in URLs, logs or analytics).

## GET /api/sessions/current

`200 { session }`, `404 no_session`, or `410 session_expired`.

## POST /api/sessions/current/reveals

Body: `{ "wheel": "alignment" | "strength" | "speed" | "intelligence" | "durability" |
"stamina" | "luck" | "power" | "ability" | "weapon" | "companion" }`.

`200 { result, session }`. Revealing the same wheel again returns the same result.
Revealing the last wheel completes the character (an Antihero completes only after its
choice, below). `404`, `410`, `429` as above (per-session limit).

**Reveal order (rules v2 sessions, ADR-026):** strength, speed, intelligence, durability,
stamina, luck, power, ability, weapon, companion, then alignment last. Revealing a wheel
before every earlier one is revealed returns `409 out_of_order` and changes nothing.
Sessions started under rules v1 keep their original any-order behaviour.

Results:

- alignment: `{ wheel, kind: "alignment", alignment: "hero" | "villain" | "antihero" }`
  (`antihero` only in rules v2 sessions)
- stat: `{ wheel, kind: "stat", value, band }`
- trait: `{ wheel, kind: "trait", optionId, label, tier }`

## POST /api/sessions/current/complete

Body: none or `{}`. `200 { session }` with `session.character`. Idempotent:
`completedAt` is set once, even under concurrent requests. Reveals the remaining wheels in
reveal order. For an Antihero without a chosen path, the session stays `open` with
`pendingChoice: "antihero_path"` and no `character`.

## POST /api/sessions/current/antihero-path

Body: `{ "path": "save" | "destroy" }` (any other field → `400`). Same-origin only (`403`).
Under the session row lock:

| Situation                                           | Status          | Result                                |
| --------------------------------------------------- | --------------- | ------------------------------------- |
| Antihero, every wheel revealed, no path yet         | 200             | path recorded, character completed    |
| Same path as already recorded (retry, double click) | 200             | unchanged                             |
| A different path is already recorded                | 409             | `choice_locked` (the choice is final) |
| Not an Antihero, or wheels still unrevealed         | 409             | `choice_unavailable`                  |
| No session / expired / rate limited                 | 404 / 410 / 429 | as above                              |

The path never changes stats, score, rarity or rank.

## Session object

`pendingChoice`: `"antihero_path"` while an Antihero waits for its choice (every wheel revealed, not completed), otherwise `null`. Public characters include `antiheroPath`: `"save" | "destroy"` for Antiheroes, `null` otherwise; leaderboard entries may have `alignment: "antihero"` (all-characters board only).

```json
{
  "status": "open | completed | expired",
  "createdAt": "ISO-8601 UTC, ms",
  "expiresAt": "ISO-8601 UTC, ms",
  "rulesVersion": 1,
  "revealedCount": 3,
  "totalWheels": 11,
  "wheels": [
    { "id": "strength", "kind": "stat", "label": "Strength", "revealed": true, "result": {} }
  ],
  "character": "present only when status is completed"
}
```

## GET /api/leaderboards

Query: `board=all|heroes|villains` (default `all`), `limit=1..50` (default 25),
`cursor` (opaque, from `nextCursor`). Any other parameter → `400`.

`200 { board, season, entries: [{ rank, id, name, alignment, rarity, score, createdAt }], nextCursor }`.

Order (ADR-016/021): `score DESC, createdAt ASC, id ASC`. Only completed, visible
characters of the current season. Ranks are exact positions at query time; characters
completed between page requests can shift later ranks.

## Client usage (Phase 4)

The `/spin` page uses these endpoints through `src/lib/client/spin-api.ts` (ADR-024): one `crypto.randomUUID()` key per new session, kept in memory and reused on retries; automatic retries only for network errors, timeouts and 5xx; no lookup of the current session when the request had no `sd_session` cookie.

## GET /api/characters/{id}

`200 { character }` for a completed, visible character; `404` otherwise (including
unfinished characters, so their ids can't be probed).

## Public pages (Phase 5)

The pages don't call these endpoints over HTTP; they use the same server functions (ADR-025), so they share their rules:

- `/characters/{id}`: same visibility as `GET /api/characters/{id}`; HTTP 404 otherwise. `/characters/{id}/opengraph-image` follows the same rule.
- `/leaderboards`, `/leaderboards/heroes`, `/leaderboards/villains`: same order, eligibility and opaque cursor as `GET /api/leaderboards` (`?cursor=` from "Next page"; 25 per page). An invalid cursor shows a notice (HTTP 200) instead of 400.

## Moderation and admin (Phase 6, ADR-027)

Public:

- `POST /api/characters/{id}/reports` `{ "reason": "OFFENSIVE" | "SPAM" | "OTHER" }` → `202`. Only for public characters (`404` otherwise). JSON only (`415`), same-origin (`403`), 5 per hour per IP (`429` + `Retry-After`). Stores no reporter identity.

Admin (cookie `sd_admin`; every mutation: same-origin, JSON only, strict body, audited):

| Method | Path                                    | Body                                       | Result                                                                                             |
| ------ | --------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| POST   | `/api/admin/session`                    | `{ email, password }`                      | `200` + cookie; `401 invalid_credentials` (same for unknown email, wrong password, lockout); `429` |
| DELETE | `/api/admin/session`                    | —                                          | `200`; session revoked                                                                             |
| POST   | `/api/admin/characters/{id}/visibility` | `{ hidden: boolean, note?: string ≤ 200 }` | `200`; `401` without a session; `404` unknown or unfinished                                        |
| POST   | `/api/admin/reports/{id}/dismiss`       | `{}`                                       | `200`; `404` unknown                                                                               |

Hiding a character removes it from its public page, the API and every leaderboard, and closes its open reports as actioned. It also cancels the character's pending reel renders and makes its videos unpublishable (Phase 12).

## Reels (Phase 12, ADR-031)

Admin only (cookie `sd_admin`; mutations: same-origin, JSON only, strict body, audited):

| Method | Path                                       | Body                                            | Result                                                                                                                                                                                                                 |
| ------ | ------------------------------------------ | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/api/admin/reels`                         | `{ characterId, pace?: "standard" \| "quick" }` | `202 {outcome: "queued" \| "requeued", render}`; `200 {outcome: "exists"}` for a queued, rendering or finished job; `404` unknown; `409 not_eligible` (hidden, unfinished, no event log, or a log that doesn't verify) |
| POST   | `/api/admin/reels/{id}/retry`              | `{}`                                            | `200`; `409 conflict` unless `FAILED` or `CANCELLED`                                                                                                                                                                   |
| POST   | `/api/admin/reels/{id}/cancel`             | `{}`                                            | `200`; `409 conflict` unless `QUEUED` or `RENDERING`                                                                                                                                                                   |
| GET    | `/api/admin/reels/{id}/video[?download=1]` | —                                               | `200`/`206` (Range) MP4 from local storage, or `302` to the Blob URL; `download=1` adds `Content-Disposition: attachment` (Blob: `?download=1`); `401` without a session; `404` if not rendered                        |

Rendering happens in the separate worker (`npm run reel:worker`), never in a request.

## Publishing (Phase 13, ADR-032)

Admin only (same rules as above). Refusals are `409` with a code and a plain-language message.

| Method | Path                                                                | Body                                                                                                                                                                                               | Result                                                                                                                                                               |
| ------ | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/api/admin/publishing/settings`                                    | `{ mode?, dailyLimit? 0–25, minSelectionScore? 0–100, autoRenderPerDay? 0–20, reactionThresholds?: {weakTotal, strongTotal, lowStat, highStat, balancedSpread, cooldownReels} \| null, confirm? }` | `200 {settings}`; `409 confirmation_required \| publishing_disabled \| credentials_unverified \| no_verified_publication \| paused` (switching on AUTO_PUBLISH only) |
| POST   | `/api/admin/publishing/check-credentials`                           | `{}`                                                                                                                                                                                               | `200 {username, quota}`; `409 not_configured \| mismatch \| error`                                                                                                   |
| POST   | `/api/admin/publishing/pause`, `/resume`                            | `{}`                                                                                                                                                                                               | `200`                                                                                                                                                                |
| POST   | `/api/admin/publications`                                           | `{ renderId }`                                                                                                                                                                                     | `201 {publication}` (PENDING_REVIEW); `409 manual_mode \| duplicate \| not_publishable` (incl. videos without a public https URL)                                    |
| POST   | `/api/admin/publications/{id}/approve \| reject \| cancel \| retry` | `{}`                                                                                                                                                                                               | `200 {publication}`; `409 manual_mode \| wrong_state \| duplicate \| not_publishable \| busy`                                                                        |

Cron (`Authorization: Bearer $CRON_SECRET`): `GET /api/cron/reels` (daily selection; never calls Instagram), `GET /api/cron/publish` (up to 5 publisher steps; optional schedule).

## Consent and contact (Phase 7, ADR-028)

Both are same-origin and JSON only (`403` / `415`), with strict bodies (`400`).

- `POST /api/consent` `{ "advertising": boolean }` → `200`, sets `sd_consent` (1 year, SameSite=Lax) and stores a `ConsentRecord` (policy version, choice, time). Limit: 30 per hour per IP (`429`).
- `POST /api/contact` `{ name?, email, topic, message, acknowledged: true, website: "" }`:
  - `202`: sent by SMTP as plain text; never stored
  - `503`: SMTP isn't configured
  - `502`: delivery failed
  - `429`: over 5 per hour per IP
  - `400`: invalid input, including CR/LF in single-line fields

  A filled `website` honeypot gets `202` but nothing is sent.
