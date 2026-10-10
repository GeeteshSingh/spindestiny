# SpinDestiny — Security Threat Model

> Status: Phase 0 stub. Updated during Phase 8 (Security hardening).

## Trust boundaries

- **Visitor browser** → untrusted. No stat values accepted as inputs.
- **Server (Next.js route handlers)** → authoritative for all game outcomes.
- **Database** → trusted internal system; accessed only by server-side code.
- **Admin browser** → trusted only with a valid first-party admin session (`sd_admin`, validated in the database on every request; ADR-027).

## Threats and mitigations

| Threat                                       | Impact                                           | Mitigation                                                                                                                                                                                                                                                                             |
| -------------------------------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Client submits fabricated stats              | Score manipulation, leaderboard corruption       | Stats generated server-side only; client input is session token                                                                                                                                                                                                                        |
| Duplicate generation requests                | Duplicate characters                             | Idempotency token + DB unique constraint + transaction                                                                                                                                                                                                                                 |
| Admin route exposure                         | Unauthorized data access / modification          | DB-validated admin session on every admin page and API (`requireAdmin`, admin handlers); middleware redirect is only a convenience; pages `noindex`                                                                                                                                    |
| XSS in character names                       | DOM injection                                    | Zod input validation; React escaping; CSP header                                                                                                                                                                                                                                       |
| SQL injection                                | Data corruption / exfiltration                   | Prisma parameterised queries throughout                                                                                                                                                                                                                                                |
| Rate-limit bypass / spam                     | Resource exhaustion                              | Per-IP rate limiting (Upstash Redis in prod)                                                                                                                                                                                                                                           |
| Secret leakage                               | Credential exposure                              | `.env` gitignored; `NEXT_PUBLIC_` prefix only for safe public values                                                                                                                                                                                                                   |
| Session hijacking                            | Account takeover                                 | HttpOnly + Secure + SameSite cookies                                                                                                                                                                                                                                                   |
| CSRF on admin mutations                      | Unauthorized state changes                       | `SameSite=Strict` admin cookie + Origin / `Sec-Fetch-Site` check (403) + JSON-only bodies (415 otherwise, so cross-site HTML forms can't post) + strict Zod schemas. No separate CSRF token (ADR-027)                                                                                  |
| Donation config tampering                    | Fraudulent UPI recipient                         | UPI ID read from server env only; never from client request                                                                                                                                                                                                                            |
| Client submits score, attributes or rarity   | Leaderboard corruption                           | Request bodies are strict Zod schemas; unknown fields rejected; values only ever come from the server engine; DB CHECK constraints                                                                                                                                                     |
| Reading unrevealed results early             | Selective abandonment                            | API returns only revealed wheels; unfinished characters 404 publicly                                                                                                                                                                                                                   |
| Re-rolling by abandoning sessions            | Inflated leaderboard through repeated attempts   | One open session per visitor cookie (starting again resumes); per-IP rate limit on new sessions. **Residual risk (accepted by owner for the free MVP):** clearing cookies, private browsing or changing network bypasses this; monitored via the aggregate session-to-completion ratio |
| Shared IPs (mobile carrier NAT)              | Legitimate users rate-limited                    | Per-IP limit applies only to creating sessions; generous configurable values; per-session limit protects reveals; 429 with `Retry-After` and clear message; tuning per ADR-018                                                                                                         |
| Stolen or leaked idempotency key (Phase 3)   | Session takeover (the cookie is derived from it) | Key is 122 random bits, sent only in a header, stored only hashed; clients keep it in memory only (API.md); same value as the cookie it replaces                                                                                                                                       |
| Spoofed `X-Forwarded-For` off Vercel         | Rate-limit evasion                               | Only spreads one client across buckets; on Vercel the platform sets these headers. Documented in ADR-023                                                                                                                                                                               |
| Concurrent requests racing past a rate limit | Limit exceeded by simultaneous requests          | Atomic admission (single Lua script on Upstash; synchronous in memory); tested with 50 simultaneous requests on real Redis and at the API level                                                                                                                                        |
| Rate-limit store outage                      | Limits not enforced while it lasts               | Fail-open by design (abuse brake, not a security boundary); `rate_limit_store_error` logged                                                                                                                                                                                            |
| Deep leaderboard pages                       | Slow count queries                               | Index-backed count; limit ≤ 50 per page; revisit with real traffic (ADR-023)                                                                                                                                                                                                           |
| Predictable public ids                       | Enumeration of characters                        | 12-char lowercase base36 ids from `crypto` (~62 bits); unfinished characters never resolvable                                                                                                                                                                                          |

| Admin password guessing | Account takeover | scrypt hashes; 5 failures → 15 min lockout; 10 attempts / 15 min per IP and per email; identical responses for unknown email, wrong password and lockout; equal-cost check for unknown emails |
| Admin session theft | Moderation abuse | HttpOnly + Secure + SameSite=Strict cookie; only token hashes stored; 8 h absolute expiry; sign-out revokes server-side; disabling an admin ends their sessions |
| Tampering with the audit trail | Hidden misuse | `AuditEvent` insert-only via database trigger (UPDATE/DELETE raise); written in the same transaction as each admin action |
| Report flooding | Moderator overload | 5 reports per hour per hashed IP; reports store only character and reason |

## Phase 8 review (2026-10-10)

### Controls added

- **Content Security Policy and headers** (ADR-029, `src/lib/server/csp.ts`):
  - `default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-src 'none'`
  - `script-src 'self' 'unsafe-inline'`: Next.js inline bootstrap, no nonces
  - `'unsafe-eval'` and `ws:` in development only
  - `upgrade-insecure-requests` and HSTS (2 years) only for an HTTPS site URL
  - COOP `same-origin`, a restrictive Permissions-Policy, `X-XSS-Protection: 0`, no `X-Powered-By`
- **Log hygiene:** all server logging goes through `src/lib/server/log.ts`, which keeps an event name and fixed context and redacts emails, IPs, tokens and URL credentials (≤ 300 characters). A test fails if raw `console.*` calls appear in `src/lib` or `src/app/api`.
- **Dependencies:** `overrides` pin patched `postcss` (8.5.29), `mysql2` (3.24.5) and `deepmerge-ts` (8.0.2). `npm audit --omit=dev`: **0**. Full audit: **5 high**, all in the ESLint toolchain (`eslint-config-next` → `@next/eslint-plugin-next` → `fast-glob` → `micromatch` → `braces` ≤ 3.0.3, GHSA-vfj7-8cjw-p6xm). There is no patched `braces` release. It's dev-only and never deployed; the risk is denial of service of the lint tool on crafted glob input. **Owner risk acceptance needed.**

### Abuse scenarios (from the brief) and evidence

| Scenario                                      | Evidence                                                                                            |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Repeated generation requests                  | Per-IP limits (integration: 429 + Retry-After; bursts admit at most the limit)                      |
| Concurrent requests                           | Atomic admission; 20 concurrent starts or choices → one outcome (integration)                       |
| Score / attribute manipulation                | Strict bodies reject `score`, stats and rarity (integration); server-only generation                |
| Display-name abuse                            | Names are generated from curated lists; no user text; reports and hide (Phase 6)                    |
| Spam submissions                              | Reports 5 per hour, contact 5 per hour, consent 30 per hour per IP; honeypot (unit and integration) |
| Leaderboard manipulation                      | Only completed, visible characters; hidden ones excluded; ordering contract tests                   |
| Unauthorised admin requests                   | 401 without a valid DB session; 403 cross-site; 415 non-JSON (integration and HTTP)                 |
| Consent bypass                                | `ConsentGate` renders nothing without consent; withdrawal reloads (unit)                            |
| Donation config tampering                     | Server-only env, validated; invalid values disable the section (unit)                               |
| Direct requests to hidden or protected routes | Hidden characters 404 everywhere; `/admin*` redirects; admin APIs 401 (integration and HTTP)        |

### Remaining risks

- `'unsafe-inline'` in `script-src`. A nonce-based CSP would require per-request rendering of every page; revisit if third-party scripts are added.
- Admin accounts have no MFA (recommended before launch) and no in-app password change (use the seed script).
- Rate limits are per instance without Upstash.
- A real-browser accessibility review (screen reader, contrast, zoom) and Lighthouse have not been run (browser restriction).
- Backups depend on the managed Postgres provider (see `OPERATIONS_RUNBOOK.md`).
