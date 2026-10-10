# Phase 6 — Admin

> Report created 2026-10-10. All changes are **uncommitted** (base commit `da81604`, on top of
> the uncommitted Phase 4 Amendment A).

## 1. Phase summary

| Item          | Detail                                                                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Phase         | 6, Admin (`IMPLEMENTATION_PLAN.md`: admin auth, dashboard, moderation, audit log)                                                                |
| Objective     | Moderators can sign in, hide or restore characters, handle visitor reports, and review an audit trail                                            |
| Status        | Implemented and verified with non-browser checks; Playwright gate test written but not run                                                       |
| Authorisation | Accelerated execution of Batch A (Phases 6–8) granted 2026-10-10                                                                                 |
| Decision      | Admin auth uses **first-party admin sessions** instead of NextAuth v5 (owner decision 2026-10-10; ADR-027)                                       |
| Dependencies  | Phase 3 rate limiter and request guards; Phase 5 visibility rule (`hiddenAt`)                                                                    |
| Assumptions   | One admin role (`ADMIN`); accounts created by the operator via the seed script; reports carry a reason only (no free text, no reporter identity) |

## 2. Acceptance criteria (`docs/PHASE_GATES.md`, Phase 6)

| Criterion                                             | Status           | Evidence                                                                                                                                                                                                                                                                                   |
| ----------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Unauthenticated `/admin` redirects to `/admin/login`  | **PASS**         | curl against the production build: `/admin`, `/admin/characters`, `/admin/reports`, `/admin/audit` all return `307 → /admin/login`; the admin API returns 401 without a session. Every console page also calls `requireAdmin()`, which validates the session in the database and redirects |
| Every admin mutation records an AuditEvent            | **PASS**         | `tests/integration/admin.test.ts`: hide, unhide and dismiss are each audited with admin id and target; sign-in, sign-out and failures are audited; UPDATE and DELETE on `AuditEvent` raise ("insert-only")                                                                                 |
| Playwright E2E: login → moderate → verify leaderboard | **NOT VERIFIED** | `tests/e2e/admin.spec.ts` was written but not run (browser restriction). The same flow is covered at the API level by the integration test "hiding removes the character from public pages and every board; unhiding restores it"                                                          |

## 3. Implementation details

### Features

- **Sign-in:** `/admin/login`, a JSON `POST /api/admin/session`. Sign-out: `DELETE /api/admin/session`.
- **Console:**
  - Overview: counts of completed and hidden characters, open sessions and open reports
  - Characters: search by id or name; hide (with confirmation) or restore
  - Reports: open reports with hide or dismiss
  - Audit log: latest 100 events, in UTC
- **Public:** "Report this character" on character pages (`POST /api/characters/{id}/reports`).
- **Seed:** `npm run db:seed` (`prisma/seed.ts`) creates or resets the admin from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. It refuses the example placeholder and passwords shorter than 12 characters, and never prints the password.

### Security design (ADR-027)

- **Passwords:** scrypt (N = 2^15, r = 8, p = 1, salted), compared in constant time.
- **Session cookie:** `sd_admin` holds a random 32-byte token; HttpOnly, SameSite=Strict, Secure in production, 8 h absolute. Only its SHA-256 hash is stored, and sign-out revokes it.
- **Throttling:**
  - lockout after 5 failures, for 15 minutes
  - 10 attempts per 15 minutes per hashed IP and per hashed email
  - the same 401 for every failure type
  - an equal-cost check for unknown emails
- **CSRF:** SameSite=Strict, an Origin / `Sec-Fetch-Site` check (403), JSON-only bodies (415) and strict Zod schemas.
- **Guarding:** every page and API checks the session in the database. Middleware only adds an early redirect. Admin pages are `noindex, nofollow` and dynamic, so they're never cached.

### Database

Migration `20261013000000_admin_moderation_audit` adds new tables only; existing data is untouched.

| Object             | Detail                                                              |
| ------------------ | ------------------------------------------------------------------- |
| Enums              | `AdminRole`, `ReportReason`, `ReportStatus`                         |
| `AdminUser`        | lower-case email (CHECK), scrypt hash, lockout fields, `disabledAt` |
| `AdminSession`     | token hash, expiry, revocation                                      |
| `ModerationReport` | character FK (cascade), reason, status, resolver                    |
| `AuditEvent`       | insert-only via the `audit_event_insert_only()` trigger             |

Prisma generated the SQL from the schema diff; the trigger and CHECK are hand-written. The migration test confirms there's no drift.

### Configuration and dependencies

- **No new dependencies.**
- **`.env.example`:** the unused `NEXTAUTH_*` variables were removed. `ADMIN_EMAIL` and `ADMIN_PASSWORD` are used only by the seed script.
- **Launch checklist:** updated.

### Privacy

- **Cookie policy:** documents the moderators-only `sd_admin` cookie.
- **Privacy policy:** documents reports (character and reason only; IP counted via a keyed hash for at most an hour).
- **Privacy data map:** updated.
- **Audit log:** doesn't record the email of failed sign-ins for unknown accounts.

### Files

New:

- `prisma/migrations/20261013000000_admin_moderation_audit/migration.sql`
- `prisma/seed.ts`
- `src/lib/admin/{password,service,handlers,server}.ts`
- `src/middleware.ts`
- `src/app/admin/layout.tsx`
- `src/app/admin/login/page.tsx`
- `src/app/admin/(console)/{layout,page}.tsx`, `src/app/admin/(console)/{characters,reports,audit}/page.tsx`
- `src/app/api/admin/session/route.ts`
- `src/app/api/admin/characters/[id]/visibility/route.ts`
- `src/app/api/admin/reports/[id]/dismiss/route.ts`
- `src/app/api/characters/[id]/reports/route.ts`
- `src/components/admin/admin-actions.tsx`
- `tests/unit/admin/password.test.ts`
- `tests/integration/admin.test.ts`
- `tests/e2e/admin.spec.ts`
- this report

Moved:

- `src/app/admin/page.tsx` → `src/app/admin/(console)/page.tsx` (rewritten)

Modified:

- `prisma/schema.prisma`
- `src/app/characters/[id]/page.tsx` (report control)
- `src/app/cookie-policy/page.tsx`, `src/app/privacy-policy/page.tsx`
- `.env.example`
- `tests/integration/migration.test.ts`
- docs: `API.md`, `ARCHITECTURE.md`, `DECISIONS.md` (ADR-027), `IMPLEMENTATION_PLAN.md`, `LAUNCH_CHECKLIST.md`, `OPERATIONS_RUNBOOK.md`, `PHASE_GATES.md`, `PRIVACY_DATA_MAP.md`, `SECURITY_THREAT_MODEL.md`, `TEST_REPORT.md`

## 4. Testing evidence

| Command                                                                              | Result                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint`                                                                       | PASS, 0 problems                                                                                                                                                                                      |
| `npm run format:check`                                                               | PASS                                                                                                                                                                                                  |
| `tsc --noEmit` (app and tests)                                                       | PASS for all source files. In the working tree, `.next/types/validator.ts`, which Next.js generates, still referenced the moved page. That's stale build output; a fresh copy type-checks with exit 0 |
| `npm run test:run`                                                                   | **423/423**                                                                                                                                                                                           |
| `npm run test:integration` (disposable Postgres with a Danish collation; test Redis) | **138/138** (16 new)                                                                                                                                                                                  |
| `next build` (isolated copy, to avoid your dev server's `.next`)                     | PASS                                                                                                                                                                                                  |
| curl against `next start` (production build)                                         | redirects 307; sign-in page 200 + `noindex`; admin API 401                                                                                                                                            |

**Integration coverage:**

- **Cookie and storage:** cookie attributes; only hashes stored; the email lower-cased.
- **Failed sign-ins:** the same response for a wrong password and an unknown email; the unknown email isn't recorded.
- **Throttling:** lockout after 5 failures and recovery after 15 minutes; IP rate limit returns 429 with `Retry-After`.
- **Request guards:** cross-site and form posts rejected (403 and 415).
- **Sessions:** expire after 8 h; revoked by sign-out; ended by disabling the admin; forged and oversized tokens ignored.
- **Mutation guards:** 401 without or with a forged cookie, 403, 415, and 400 for extra fields.
- **Moderation:**
  - hiding removes the character from the public API and the leaderboard, and unhiding restores it, both audited
  - unknown, malformed and unfinished ids get 404
- **Reports:** public reports store no identity; invalid reasons get 400; 5 per hour per IP; hiding closes reports as actioned; dismissing is audited.
- **Constraints:** the audit log is insert-only and the email lower-case constraint holds.

**Failures and fixes:**

- One integration test failed because of my helper, not the product: it picked the "latest" character by `createdAt` under a frozen test clock, so two characters tied. It now uses the id from the server response.
- An unescaped apostrophe failed lint and was fixed.
- The first build attempt was blocked by the permission system (an `rm -rf` in the command) and rerun without deletion.

**Not run:**

- Playwright `tests/e2e/admin.spec.ts`, plus every browser check. Owner instruction.
- The e2e spec needs `E2E_ADMIN_EMAIL` and `E2E_ADMIN_PASSWORD`, and an admin seeded in the e2e database, which `scripts/run-e2e.mjs` doesn't do yet.

## 5. Manual verification checklist

Before you start, apply the migration and create your admin:

```sh
npx prisma migrate deploy --config prisma/config.ts
npm run db:seed   # uses ADMIN_EMAIL / ADMIN_PASSWORD from .env.local (≥ 12 chars, not the placeholder)
```

| #   | Steps                                                                | Expected                                                                                                                                       |
| --- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Open `/admin` signed out                                             | Redirected to "Moderator sign-in"                                                                                                              |
| 2   | Sign in with a wrong password                                        | "Email or password is incorrect, or the account is temporarily locked."                                                                        |
| 3   | Sign in correctly                                                    | Overview with four counts; header shows "Signed in as …"                                                                                       |
| 4   | Characters → search by name or id → **Hide** (confirm)               | The button becomes **Restore**; the public character page is a 404; the character leaves every leaderboard                                     |
| 5   | **Restore** it                                                       | The page and leaderboard entries come back                                                                                                     |
| 6   | As a visitor, on a character page → **Report this character** → Send | "Thanks. A moderator will review it."; the report appears under Admin → Reports                                                                |
| 7   | Reports → **Dismiss report**, or **Hide**                            | The report disappears from the open list; hiding closes all of that character's reports                                                        |
| 8   | Audit log                                                            | Entries for sign-in, hide, unhide, dismiss and sign-out, with UTC times                                                                        |
| 9   | **Sign out**, then use the browser back button to an admin page      | Redirected to sign-in                                                                                                                          |
| 10  | Edge cases                                                           | 6 reports in an hour from one network gets "Too many reports"; 5 wrong passwords lock the account for 15 minutes (`npm run db:seed` resets it) |

## 6. Outstanding work

- **Playwright gate test** not run. The e2e runner also needs an admin seeding step: a small change to `scripts/run-e2e.mjs` when browser tests are authorised.
- **No admin password change in the UI:** use the seed script. No multi-factor authentication. Both are recommended before public launch (Phase 8 review).
- **Admin rate limits** use the in-memory store without Upstash (per instance), like the game API.
- **Audit log retention:** it grows indefinitely; a retention policy is needed with the legal pages (Phase 7).
- **Carried over:** everything in the Phase 4 Amendment A report; nothing is committed.

## 7. Handoff

- **Ready for review:** yes, with the Playwright criterion pending manual or authorised verification.
- **Can dependent phases proceed?** Yes. Phase 7 (privacy, legal, consent, UPI) doesn't depend on the outstanding item.
- **Decision needed:** none for Phase 6. MFA for admins is a recommendation for Phase 8, not a blocker.

## Report history

- 2026-10-10: created.
