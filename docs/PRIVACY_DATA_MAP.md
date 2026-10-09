# SpinDestiny — Privacy Data Map

> Status: Phase 0 stub. Updated as each feature is implemented.

## Data collected

| Data                       | Source                  | Purpose                       | Stored                               | Retention                  |
| -------------------------- | ----------------------- | ----------------------------- | ------------------------------------ | -------------------------- |
| Anonymous session token    | Server-generated UUID   | Idempotency; session tracking | Signed HttpOnly cookie + DB          | Session duration + 30 days |
| Character attributes       | Server-generated        | Game outcome                  | DB (`Character`)                     | Indefinite while published |
| Character display name     | User-entered (optional) | Leaderboard identity          | DB (`Character`)                     | Indefinite while published |
| IP address                 | HTTP request            | Rate limiting                 | Logs only (not persisted to DB)      | Log retention policy TBD   |
| Cookie/consent preferences | User choice             | Compliance                    | Signed cookie + DB (`ConsentRecord`) | Until changed or 1 year    |
| Contact form content       | User-submitted          | Support                       | Email relay; not persisted to DB     | Operator email retention   |
| Admin email                | Env var / seed          | Authentication                | DB (`AdminUser`, bcrypt hash)        | Until account deleted      |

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
