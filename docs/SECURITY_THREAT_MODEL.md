# SpinDestiny — Security Threat Model

> Status: Phase 0 stub. Updated during Phase 8 (Security hardening).

## Trust boundaries

- **Visitor browser** → untrusted. No stat values accepted as inputs.
- **Server (Next.js route handlers)** → authoritative for all game outcomes.
- **Database** → trusted internal system; accessed only by server-side code.
- **Admin browser** → trusted only after authenticated NextAuth session with `role: ADMIN`.

## Threats and mitigations

| Threat                          | Impact                                     | Mitigation                                                           |
| ------------------------------- | ------------------------------------------ | -------------------------------------------------------------------- |
| Client submits fabricated stats | Score manipulation, leaderboard corruption | Stats generated server-side only; client input is session token      |
| Duplicate generation requests   | Duplicate characters                       | Idempotency token + DB unique constraint + transaction               |
| Admin route exposure            | Unauthorized data access / modification    | NextAuth session + middleware guard on `/admin/**`                   |
| XSS in character names          | DOM injection                              | Zod input validation; React escaping; CSP header                     |
| SQL injection                   | Data corruption / exfiltration             | Prisma parameterised queries throughout                              |
| Rate-limit bypass / spam        | Resource exhaustion                        | Per-IP rate limiting (Upstash Redis in prod)                         |
| Secret leakage                  | Credential exposure                        | `.env` gitignored; `NEXT_PUBLIC_` prefix only for safe public values |
| Session hijacking               | Account takeover                           | HttpOnly + Secure + SameSite cookies                                 |
| CSRF on admin mutations         | Unauthorized state changes                 | Next.js App Router same-origin enforcement + CSRF token              |
| Donation config tampering       | Fraudulent UPI recipient                   | UPI ID read from server env only; never from client request          |

## Open items (to be assessed in Phase 8)

- CSP policy fine-tuning
- Dependency vulnerability scanning schedule
- Database backup and recovery procedures
- Incident response plan
