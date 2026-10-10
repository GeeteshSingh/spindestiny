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

**Phase 3 note:** the session cookie is set only by `POST /api/sessions`. No page calls the API yet, so ordinary browsing still sets no cookies (the Phase 1 e2e test checks this). The cookie policy and privacy pages must be updated to describe `sd_session` before the spin UI calls the API (Phase 4 gate).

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
