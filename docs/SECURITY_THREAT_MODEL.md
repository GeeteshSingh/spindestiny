# SpinDestiny — Security Threat Model

> Status: Phase 0 stub. Updated during Phase 8 (Security hardening).

## Trust boundaries

- **Visitor browser** → untrusted. No stat values accepted as inputs.
- **Server (Next.js route handlers)** → authoritative for all game outcomes.
- **Database** → trusted internal system; accessed only by server-side code.
- **Admin browser** → trusted only after authenticated NextAuth session with `role: ADMIN`.

## Threats and mitigations

| Threat                                     | Impact                                         | Mitigation                                                                                                                                                                                                                                                                             |
| ------------------------------------------ | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Client submits fabricated stats            | Score manipulation, leaderboard corruption     | Stats generated server-side only; client input is session token                                                                                                                                                                                                                        |
| Duplicate generation requests              | Duplicate characters                           | Idempotency token + DB unique constraint + transaction                                                                                                                                                                                                                                 |
| Admin route exposure                       | Unauthorized data access / modification        | NextAuth session + middleware guard on `/admin/**`                                                                                                                                                                                                                                     |
| XSS in character names                     | DOM injection                                  | Zod input validation; React escaping; CSP header                                                                                                                                                                                                                                       |
| SQL injection                              | Data corruption / exfiltration                 | Prisma parameterised queries throughout                                                                                                                                                                                                                                                |
| Rate-limit bypass / spam                   | Resource exhaustion                            | Per-IP rate limiting (Upstash Redis in prod)                                                                                                                                                                                                                                           |
| Secret leakage                             | Credential exposure                            | `.env` gitignored; `NEXT_PUBLIC_` prefix only for safe public values                                                                                                                                                                                                                   |
| Session hijacking                          | Account takeover                               | HttpOnly + Secure + SameSite cookies                                                                                                                                                                                                                                                   |
| CSRF on admin mutations                    | Unauthorized state changes                     | Next.js App Router same-origin enforcement + CSRF token                                                                                                                                                                                                                                |
| Donation config tampering                  | Fraudulent UPI recipient                       | UPI ID read from server env only; never from client request                                                                                                                                                                                                                            |
| Client submits score, attributes or rarity | Leaderboard corruption                         | Request bodies are strict Zod schemas; unknown fields rejected; values only ever come from the server engine; DB CHECK constraints                                                                                                                                                     |
| Reading unrevealed results early           | Selective abandonment                          | API returns only revealed wheels; unfinished characters 404 publicly                                                                                                                                                                                                                   |
| Re-rolling by abandoning sessions          | Inflated leaderboard through repeated attempts | One open session per visitor cookie (starting again resumes); per-IP rate limit on new sessions. **Residual risk (accepted by owner for the free MVP):** clearing cookies, private browsing or changing network bypasses this; monitored via the aggregate session-to-completion ratio |
| Shared IPs (mobile carrier NAT)            | Legitimate users rate-limited                  | Per-IP limit applies only to creating sessions; generous configurable values; per-session limit protects reveals; 429 with `Retry-After` and clear message; tuning per ADR-018                                                                                                         |
| Predictable public ids                     | Enumeration of characters                      | 12-char lowercase base36 ids from `crypto` (~62 bits); unfinished characters never resolvable                                                                                                                                                                                          |

## Open items (to be assessed in Phase 8)

- CSP policy fine-tuning
- Dependency vulnerability scanning schedule
- Database backup and recovery procedures
- Incident response plan
