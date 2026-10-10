# SpinDestiny — Launch Checklist

> Items must be verified (not just assumed) before controlled launch.
> [BLOCKER] = cannot launch without this. [REVIEW] = requires professional review.

## Technical

- [ ] Production build succeeds (`npm run build`)
- [ ] All unit and integration tests pass
- [ ] All E2E tests pass on production-like environment
- [ ] Zero high/critical npm audit vulnerabilities
- [ ] Lighthouse scores ≥ 90 (Performance, Accessibility, Best Practices, SEO) on key pages
- [ ] No PII in server logs or public API responses
- [ ] Security headers configured and verified
- [ ] Rate limiting active in production
- [ ] Database migrations applied to production
- [ ] Database backups configured
- [ ] Error monitoring configured (e.g. Sentry)
- [ ] Health endpoint responding

## Business and content — [BLOCKER]

- [ ] Legal operator name configured
- [ ] Business contact address configured
- [ ] Support email configured
- [ ] Grievance contact configured (India DPDP)
- [ ] All policy pages reflect actual implementation (not placeholder)

## UPI donations — [BLOCKER if enabled]

- [ ] `UPI_ID` set to verified UPI ID belonging to operator
- [ ] `UPI_RECIPIENT_NAME` set to actual recipient name
- [ ] No misleading donation language

## Advertising — [BLOCKER if enabled]

- [ ] Ad network publisher approval confirmed
- [ ] Ad consent behavior tested
- [ ] No ad scripts loaded before consent

## Legal — [REVIEW]

- [ ] DPDP Act compliance assessed by qualified legal counsel
- [ ] Age restriction requirements assessed
- [ ] Tax treatment of donations assessed
- [ ] All policy pages reviewed by legal counsel
- [ ] Asset licenses verified (see ASSET_LICENSES.md)
- [ ] [BLOCKER] Trademark/franchise-conflict search completed for every character-name list entry and trait option name (`docs/NAME_LISTS.md`, `docs/GAME_RULES.md`). Names and options are original by intent but are **not legally cleared** until this is done.

## Infrastructure

- [ ] `DATABASE_URL` set to production managed PostgreSQL
- [ ] `NEXTAUTH_SECRET` set to strong random value (≥ 32 bytes)
- [ ] `NEXTAUTH_URL` set to production domain
- [ ] `NEXT_PUBLIC_SITE_URL` set to the production origin (share links, canonical URLs and Open Graph URLs/images use it; a leftover `localhost` value would produce broken links and previews)
- [ ] `APP_HMAC_SECRET` set (≥ 32 chars); the API refuses to run without it
- [ ] HTTPS enforced
- [ ] Domain and DNS configured
- [ ] Admin account seeded with secure password
