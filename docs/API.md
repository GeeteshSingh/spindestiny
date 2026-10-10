# SpinDestiny — HTTP API (Phase 3)

All responses are JSON with `Cache-Control: no-store`. Errors use
`{ "error": { "code": "...", "message": "..." } }`. Request bodies are strict: unknown
fields (for example `score`, `strength`, `rarity`) are rejected with `400`. The server
never accepts scores, attributes or rarity from the client.

State-changing requests (`POST`) are rejected with `403 forbidden` when the browser marks
them cross-site (`Origin` not equal to the site's origin, or `Sec-Fetch-Site: cross-site`).
The session cookie is `sd_session`: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in
production, expiring with the session (7 days after start).

| Method | Path                             | Purpose                                                 |
| ------ | -------------------------------- | ------------------------------------------------------- |
| POST   | `/api/sessions`                  | Start a session, resume the open one, or replay a retry |
| GET    | `/api/sessions/current`          | Current session: revealed wheels only (resume)          |
| POST   | `/api/sessions/current/reveals`  | Reveal one wheel                                        |
| POST   | `/api/sessions/current/complete` | Reveal every remaining wheel and complete               |
| GET    | `/api/leaderboards`              | Ranked, paginated leaderboard                           |
| GET    | `/api/characters/{id}`           | A completed, visible character                          |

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
Revealing the last wheel completes the character. `404`, `410`, `429` as above
(per-session limit).

Results:

- alignment: `{ wheel, kind: "alignment", alignment: "hero" | "villain" }`
- stat: `{ wheel, kind: "stat", value, band }`
- trait: `{ wheel, kind: "trait", optionId, label, tier }`

## POST /api/sessions/current/complete

Body: none or `{}`. `200 { session }` with `session.character`. Idempotent:
`completedAt` is set once, even under concurrent requests.

## Session object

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
