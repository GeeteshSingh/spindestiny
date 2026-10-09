# SpinDestiny — Privacy Data Map

> Status: Phase 0 stub. Updated as each feature is implemented.

## Data collected

| Data                         | Source                                                            | Purpose                                   | Stored                                                                                   | Retention                                                                        |
| ---------------------------- | ----------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Anonymous session token      | Server-generated, 256-bit random                                  | Resume an unfinished session; idempotency | HttpOnly cookie; DB stores only a SHA-256 hash                                           | 7 days (approved); cookie expires with the session                               |
| Character attributes         | Server-generated                                                  | Game outcome                              | DB (`Character`)                                                                         | Indefinite while published                                                       |
| Character name               | Server-generated from word lists (rules v1: no user-entered text) | Character identity                        | DB (`Character`)                                                                         | Indefinite while published                                                       |
| IP address                   | HTTP request                                                      | Rate limiting                             | Not stored in DB. Rate-limit store keeps a keyed hash (HMAC) of the IP, never the raw IP | Rate-limit window only (≤ 1 hour); HMAC key is a server secret                   |
| Unfinished character results | Server-generated                                                  | Resume an unfinished session              | DB (`Character` with `completedAt` null), never public                                   | Deleted 30 days after expiry (approved, subject to final privacy implementation) |
| Cookie/consent preferences   | User choice                                                       | Compliance                                | Signed cookie + DB (`ConsentRecord`)                                                     | Until changed or 1 year                                                          |
| Contact form content         | User-submitted                                                    | Support                                   | Email relay; not persisted to DB                                                         | Operator email retention                                                         |
| Admin email                  | Env var / seed                                                    | Authentication                            | DB (`AdminUser`, bcrypt hash)                                                            | Until account deleted                                                            |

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
