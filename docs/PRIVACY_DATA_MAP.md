# SpinDestiny — Privacy Data Map

> Updated as each feature is implemented (latest: Phase 12, 2026-10-10).

## Data collected

| Data                                  | Source                                                                                          | Purpose                                   | Stored                                                                                               | Retention                                                                                                                                                                                                                                             |
| ------------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Session cookie `sd_session` (Phase 3) | Server: HMAC of a client-generated idempotency key                                              | Resume an unfinished session; idempotency | HttpOnly, SameSite=Lax, Secure (prod) cookie; DB stores only SHA-256 hashes of the token and the key | Cookie expires with the session (7 days); DB rows per the retention rows below                                                                                                                                                                        |
| Character attributes                  | Server-generated                                                                                | Game outcome                              | DB (`Character`)                                                                                     | Indefinite while published                                                                                                                                                                                                                            |
| Character name                        | Server-generated from word lists (no user-entered text; the player display name is separate)    | Character identity                        | DB (`Character`)                                                                                     | Indefinite while published                                                                                                                                                                                                                            |
| Player display name (ADR-036)         | Typed by the visitor before the first spin; 2–24 chars, validated and blocklisted on the server | Shown publicly with the character         | DB (`Character.playerName`); last name also in browser local storage (`sd-player-name`)              | With the character (removed when it is deleted; hidden with it by moderators)                                                                                                                                                                         |
| IP address                            | HTTP request                                                                                    | Rate limiting                             | Not stored in DB. Rate-limit store keeps a keyed hash (HMAC) of the IP, never the raw IP             | Rate-limit window only (≤ 1 hour); HMAC key is a server secret                                                                                                                                                                                        |
| Unfinished character results          | Server-generated                                                                                | Resume an unfinished session              | DB (`Character` with `completedAt` null), never public                                               | Expire after 7 days. Deleted 30 days after expiry **only while the daily clean-up runs** (`/api/cron/cleanup`, which needs a valid `CRON_SECRET` and a working scheduler); otherwise they remain stored. The privacy policy states this conditionally |
| Cookie/consent preferences            | User choice                                                                                     | Compliance                                | Signed cookie + DB (`ConsentRecord`)                                                                 | Until changed or 1 year                                                                                                                                                                                                                               |
| Contact form content                  | User-submitted                                                                                  | Support                                   | Email relay; not persisted to DB                                                                     | Operator email retention                                                                                                                                                                                                                              |
| Admin email                           | Env var / seed                                                                                  | Authentication                            | DB (`AdminUser`, scrypt hash)                                                                        | Until account deleted                                                                                                                                                                                                                                 |

**Owner analytics (ADR-035, off unless `ANALYTICS_ENABLED=true`):**

- **Daily aggregate counts** (`AnalyticsDaily`) per page, referring domain, source, UTM tags, country code (platform header only) and device category.
- **Per game session:** source, medium, campaign and country.
- **Never collected:** IP, user agent, cookies, storage, identifiers or referrer paths.
- **Opt-outs:** Do Not Track / GPC honoured.
- **Retention:** 400 days, then deleted or cleared.
- **Processor:** none beyond hosting; done in-house.

**Phase 13:** publications (`Publication`) store the selection score and reasons, the caption, Instagram container and media ids, the permalink and status times. Captions and videos contain only generated characters: no visitor input, identity or session data. The video URL and caption are sent to Meta (Instagram) for the operator's own account. Admin actions on publications are audited.

**Phase 12:** each session's server decisions are logged as `SpinEvent` rows: the event type, wheel, result, offset from the session start, character id and rules version. They hold no IP address, token, cookie, user agent or other visitor data. They are deleted with their session (unfinished sessions per the retention rule above) and otherwise kept with the completed character. Reel render jobs (`ReelRender`) and their videos show only an already-public character. Unpublished videos are deleted after 30 days, and videos of hidden characters at the next daily run.

**Phase 7:** consent evidence (`ConsentRecord`: random id, policy version, advertising yes/no, time; no IP or user identifier) is stored only when optional categories are offered (none today). The `sd_consent` cookie (1 year) holds the choice and the record id. Contact-form messages (email address, optional name, topic, message) are relayed by SMTP and never stored in the database; the contact rate limit uses the keyed IP hash (≤ 1 hour). UPI support is a link to the visitor's UPI app; the site receives no payment data.

**Phase 6:** admin accounts store an email address and a scrypt password hash (`AdminUser`); admin sessions store only token hashes (`AdminSession`, 8 h). The audit log (`AuditEvent`) records admin id, action, target and small details; failed sign-ins for unknown emails are recorded without the email. Visitor reports (`ModerationReport`) store only the character and reason, never the reporter; the report rate limit uses the same keyed IP hash as the game (≤ 1 hour). The `sd_admin` cookie is set only for moderators.

**Phase 4 Amendment A:** an Antihero's path choice (`save` or `destroy`) is stored with the character and shown publicly once the character is completed; it is game content, not personal data. The spin page remembers the sound setting (on/off, casino/cinematic) in the browser's local storage under `sd-sound`; it never leaves the device and is described on the cookie policy page.

**Phase 5:** completed, visible characters are shown publicly at `/characters/{id}`, on the leaderboards and (top 3) on the home page: name, alignment, stats, traits, score, rarity, creation date and current ranks. No session, cookie, IP-derived or moderation data is rendered, serialized or put in metadata (asserted by unit, integration and e2e tests). Public pages set no cookies.

**Phase 4:** the session cookie is set when a visitor presses "Start a new character" on `/spin` (via `POST /api/sessions`). Browsing without starting a character sets no cookies (checked by the e2e suite). The cookie policy and privacy pages describe `sd_session`, its purpose, protections and 7-day lifetime, and the retention of unfinished and completed characters.

## Data NOT collected in MVP

- Real names, emails, or account credentials from visitors (only a chosen display name, see above)
- Payment details (UPI redirect is external; no transaction data stored)
- Device fingerprints
- Behavioural tracking (no analytics scripts in MVP)

## Third-party processors (to be updated per phase)

| Processor                                 | Purpose                                    | Data sent                                              | Privacy policy            |
| ----------------------------------------- | ------------------------------------------ | ------------------------------------------------------ | ------------------------- |
| Vercel                                    | Hosting + CDN                              | Request logs, IP addresses                             | See Vercel Privacy Policy |
| Managed PostgreSQL provider (TBD)         | Database                                   | All persisted data                                     | TBD at Phase 11           |
| Ad network (disabled)                     | Advertising                                | TBD when enabled                                       | TBD before enabling       |
| Meta / Instagram (Phase 13, when enabled) | Publishing reels to the operator's account | Public video URL and caption (no visitor data)         | See Meta Privacy Policy   |
| Vercel Blob (Phase 12)                    | Reel video storage                         | Rendered videos of public characters (no visitor data) | See Vercel Privacy Policy |
| Google Fonts (render worker only)         | Fonts in rendered reels                    | Font requests from the worker host (no visitor data)   | See Google Privacy Policy |

## Applicable law assessment

- India DPDP Act 2023: preliminary assessment required (see `LEGAL_COMPLIANCE_CHECKLIST.md`)
- GDPR: applicable if EU visitors are targeted; assessment required
