# SpinDestiny — Privacy Data Map

> Status: Phase 0 stub. Updated as each feature is implemented.

## Data collected

| Data                                  | Source                                                            | Purpose                                   | Stored                                                                                               | Retention                                                                        |
| ------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Session cookie `sd_session` (Phase 3) | Server: HMAC of a client-generated idempotency key                | Resume an unfinished session; idempotency | HttpOnly, SameSite=Lax, Secure (prod) cookie; DB stores only SHA-256 hashes of the token and the key | Cookie expires with the session (7 days); DB rows per the retention rows below   |
| Character attributes                  | Server-generated                                                  | Game outcome                              | DB (`Character`)                                                                                     | Indefinite while published                                                       |
| Character name                        | Server-generated from word lists (rules v1: no user-entered text) | Character identity                        | DB (`Character`)                                                                                     | Indefinite while published                                                       |
| IP address                            | HTTP request                                                      | Rate limiting                             | Not stored in DB. Rate-limit store keeps a keyed hash (HMAC) of the IP, never the raw IP             | Rate-limit window only (≤ 1 hour); HMAC key is a server secret                   |
| Unfinished character results          | Server-generated                                                  | Resume an unfinished session              | DB (`Character` with `completedAt` null), never public                                               | Deleted 30 days after expiry (approved, subject to final privacy implementation) |
| Cookie/consent preferences            | User choice                                                       | Compliance                                | Signed cookie + DB (`ConsentRecord`)                                                                 | Until changed or 1 year                                                          |
| Contact form content                  | User-submitted                                                    | Support                                   | Email relay; not persisted to DB                                                                     | Operator email retention                                                         |
| Admin email                           | Env var / seed                                                    | Authentication                            | DB (`AdminUser`, bcrypt hash)                                                                        | Until account deleted                                                            |

**Phase 5:** completed, visible characters are shown publicly at `/characters/{id}`, on the leaderboards and (top 3) on the home page: name, alignment, stats, traits, score, rarity, creation date and current ranks. No session, cookie, IP-derived or moderation data is rendered, serialized or put in metadata (asserted by unit, integration and e2e tests). Public pages set no cookies.

**Phase 4:** the session cookie is set when a visitor presses "Start a new character" on `/spin` (via `POST /api/sessions`). Browsing without starting a character sets no cookies (checked by the e2e suite). The cookie policy and privacy pages describe `sd_session`, its purpose, protections and 7-day lifetime, and the retention of unfinished and completed characters.

## Data NOT collected in MVP

- Names, emails, or account credentials from visitors
- Payment details (UPI redirect is external; no transaction data stored)
- Device fingerprints
- Behavioural tracking (no analytics scripts in MVP)

## Third-party processors (to be updated per phase)

| Processor                         | Purpose       | Data sent                  | Privacy policy            |
| --------------------------------- | ------------- | -------------------------- | ------------------------- |
| Vercel                            | Hosting + CDN | Request logs, IP addresses | See Vercel Privacy Policy |
| Managed PostgreSQL provider (TBD) | Database      | All persisted data         | TBD at Phase 11           |
| Ad network (disabled)             | Advertising   | TBD when enabled           | TBD before enabling       |

## Applicable law assessment

- India DPDP Act 2023: preliminary assessment required (see `LEGAL_COMPLIANCE_CHECKLIST.md`)
- GDPR: applicable if EU visitors are targeted; assessment required
