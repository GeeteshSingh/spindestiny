# Phase 8 — Security, Accessibility and Performance

> Report created 2026-10-10. All changes **uncommitted**.

## 1. Phase summary

| Item         | Detail                                                                                                                                                      |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phase        | 8: headers, CSP, accessibility audit, Lighthouse, rate limiting (`IMPLEMENTATION_PLAN.md`)                                                                  |
| Objective    | Harden the app, verify there's no PII in logs or APIs, reduce dependency risk, and check accessibility and performance as far as possible without a browser |
| Status       | Implemented. Two gate items are **not complete**: dependency audit (dev-only chain, no upstream fix) and Lighthouse (needs a browser)                       |
| Decision     | ADR-029                                                                                                                                                     |
| Dependencies | Phases 3–7 (rate limits, admin, forms, consent)                                                                                                             |
| Assumptions  | Deployment over HTTPS with `NEXT_PUBLIC_SITE_URL` set (it enables HSTS)                                                                                     |

## 2. Acceptance criteria

| Criterion                                     | Status                      | Evidence                                                                                                                                                                                                                                                    |
| --------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm audit` zero high/critical                | **FAIL (blocked upstream)** | `npm audit --omit=dev`: 0. The full audit has 5 high, all from `braces` ≤ 3.0.3 (GHSA-vfj7-8cjw-p6xm) via `eslint-config-next`; the latest `braces` (3.0.3) is still affected. Reduced from 11 by overriding patched `postcss`, `mysql2` and `deepmerge-ts` |
| Lighthouse ≥ 90 in all four categories        | **NOT VERIFIED**            | Needs a browser (owner restriction). Proxies only: no axe violations in jsdom; first-load JS 103–128 kB; static pages prerendered                                                                                                                           |
| No PII in server logs or public API responses | **PASS**                    | `tests/unit/server/security.test.ts`: redaction and an enforcement scan of `src/lib` and `src/app/api`. Integration tests assert public API field allow-lists (characters, leaderboards, sessions) and that no tokens, session ids, IPs or emails appear    |

## 3. Implementation details

- **Headers and CSP:** `src/lib/server/csp.ts` builds the policy and `next.config.ts` applies it (`poweredByHeader: false`). See ADR-029 for each directive and why `'unsafe-inline'` remains. HSTS and `upgrade-insecure-requests` are sent only when the site URL is HTTPS. Ad and media origins are added only from validated configuration.
- **Logging:** `src/lib/server/log.ts` (`logError`, `logWarning`, `redact`). 16 raw `console.*` calls in 7 server modules were converted.
- **Dependencies:** `package.json` `overrides` for `postcss` ^8.5.29, `mysql2` ^3.24.5 and `deepmerge-ts` ^8.0.2. The Prisma CLI was verified afterwards: generate, validate and all migrations (integration).
- **Accessibility:** `tests/unit/a11y/axe.test.tsx` runs axe-core 4.14 (already installed) in jsdom over 9 pages and 7 components, against WCAG 2.0–2.2 A/AA. Colour contrast is disabled there because jsdom has no layout.
- **Docs:**
  - threat model: Phase 8 review, an abuse-scenario evidence table, remaining risks
  - runbook: backups and recovery, incident response baseline
  - `.env.example`: `ADS_ALLOWED_ORIGINS`, `MEDIA_ALLOWED_ORIGINS`
- **Database:** no changes.

### Files

New:

- `src/lib/server/{csp,log}.ts`
- `tests/unit/server/security.test.ts`
- `tests/unit/a11y/axe.test.tsx`
- this report

Modified:

- config: `next.config.ts`, `package.json`, `package-lock.json`, `.env.example`
- logging call sites: `src/lib/{api/handlers,sessions/service,admin/service,admin/handlers,forms/handlers,contact/service,server/public-data}.ts`
- tests: `tests/unit/legal/pages.test.tsx` (vite-ignore comment)
- docs: `DECISIONS.md`, `SECURITY_THREAT_MODEL.md`, `OPERATIONS_RUNBOOK.md`, `PHASE_GATES.md`, `IMPLEMENTATION_PLAN.md`, `TEST_REPORT.md`

## 4. Testing evidence

| Command                                                                           | Result                                                                                                                                                                         |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run format:check`, `npm run lint`, `tsc` (app and tests), `git diff --check` | PASS                                                                                                                                                                           |
| `npx vitest run`                                                                  | **505/505** (39 files)                                                                                                                                                         |
| `npm run test:integration`                                                        | **144/144**                                                                                                                                                                    |
| `next build` (isolated copy)                                                      | PASS                                                                                                                                                                           |
| curl headers on `next start`                                                      | CSP, nosniff, DENY, `X-XSS-Protection: 0`, Referrer-Policy, COOP and Permissions-Policy present. HTTPS build: HSTS + upgrade. Local http build: neither, and no `X-Powered-By` |
| `npm audit --omit=dev` / `npm audit`                                              | 0 / 5 high (dev-only)                                                                                                                                                          |

**Failures and fixes:**

- HSTS was being sent on local production builds. Fixed, with tests.
- A test edit didn't apply because of Prettier's formatting and was redone.
- A Vite warning about the dynamic page imports in tests was silenced with `/* @vite-ignore */`.

**Not run:**

- Lighthouse.
- Real-browser axe, screen readers (NVDA/VoiceOver), colour contrast, 200% zoom, keyboard-only in a real browser.
- Playwright.

## 5. Manual verification checklist

| #   | Steps                                                                                                                                      | Expected                                                                                                      |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| 1   | `npm run build && npm start`, open DevTools → Console on `/`, `/spin` (play a full run), `/leaderboards`, a character page, `/admin/login` | No "Refused to load" or "Content Security Policy" errors; sound, animation, sharing and the OG image all work |
| 2   | DevTools → Network → any document → Response headers                                                                                       | CSP and the other headers above present; no `X-Powered-By`; no HSTS on localhost                              |
| 3   | DevTools → Lighthouse (mobile and desktop) on `/`, `/spin`, `/leaderboards`, a character page                                              | Record the four scores; the target is ≥ 90 each                                                               |
| 4   | Keyboard only through `/spin`, `/contact` (if SMTP is set), `/admin/login`, `/privacy-choices`                                             | Visible focus everywhere; logical order; errors announced                                                     |
| 5   | Browser zoom 200% and a 320 px wide window                                                                                                 | No lost content or horizontal scrolling                                                                       |
| 6   | A screen reader (VoiceOver or NVDA) on one full spin                                                                                       | Each result and reaction is read; the Antihero choice is announced                                            |

## 6. Outstanding work

- **Decision for you:** accept the dev-only `braces` audit risk until an upstream fix exists, or ask me to replace `eslint-config-next` with a hand-configured ESLint setup (more maintenance).
- **Lighthouse and the real-browser accessibility review:** your manual run.
- **Recommended before launch:** admin MFA; Upstash for cross-instance rate limits.
- **Possible future hardening:** a nonce-based CSP if third-party scripts are added beyond ads.

## 7. Handoff

- **Ready for review:** yes, with the two incomplete gate items stated above.
- **Can dependent phases proceed?** Yes. Phase 9 uses the CSP's ad-origin hook and `ConsentGate`.
- **Decision needed:** the audit risk acceptance (see section 6).

## Report history

- 2026-10-10: created.
