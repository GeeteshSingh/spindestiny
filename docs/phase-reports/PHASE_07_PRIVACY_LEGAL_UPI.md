# Phase 7 — Privacy, Consent, Legal and UPI

> Report created 2026-10-10. All changes **uncommitted**. Not legal advice: every policy is a
> draft pending review by qualified counsel.

## 1. Phase summary

| Item         | Detail                                                                                                                                                          |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phase        | 7: cookie consent, legal pages, contact form, donation section (`IMPLEMENTATION_PLAN.md`)                                                                       |
| Objective    | Accurate, configurable policies; a consent mechanism that matches what actually runs; a safe contact channel; optional, honest UPI support                      |
| Status       | Implemented and verified with non-browser checks. Launch is blocked until the operator details are configured and counsel has reviewed the policies             |
| Decisions    | ADR-028                                                                                                                                                         |
| Dependencies | Phase 6 (sign-in cookie, reports, admin overview for launch blockers)                                                                                           |
| Assumptions  | No analytics and no active ads today, so no optional consent category is shown. Contact delivery is by SMTP. UPI support is link-only (no payment verification) |

## 2. Acceptance criteria

| Criterion                                          | Status   | Evidence                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Donation hidden when env vars absent               | **PASS** | `tests/unit/legal/business.test.ts` (7 disabled configurations: absent, partial, invalid, blank, markup); `pages.test.tsx` (no section without config; no donation API route); HTTP check of the production build: `/spin` has no support section                                                         |
| Non-essential scripts absent when consent rejected | **PASS** | `consent.test.tsx`: `ConsentGate` renders no script while consent is unknown, rejected or outdated; withdrawal removes the slot and reloads the page; banner shown only when a category exists, with equal Accept and Reject; nothing pre-ticked. HTTP: no external scripts, no banner, no cookies on `/` |
| All legal pages return 200 with real content       | **PASS** | HTTP: 8 pages return 200 with content; `pages.test.tsx` renders each with one h1                                                                                                                                                                                                                          |
| Contact form XSS prevention verified               | **PASS** | `contact.test.ts` and `forms.test.ts`: text-only email with markup kept literal; CR/LF header injection rejected; strict schema. `pages.test.tsx`: an error message containing `<img onerror>` is rendered as text with no element and no execution                                                       |

Related requirements from the original brief:

| Requirement                              | Status                                                                |
| ---------------------------------------- | --------------------------------------------------------------------- |
| Cookie inventory matches the disclosures | Tested against the code's own constants                               |
| Business details accounted for           | All 7 marked "not yet published" until configured; listed on `/admin` |
| Consent controls function                | Unit-tested; NOT VERIFIED in a browser                                |

## 3. Implementation details

- **Operator details:** `src/lib/server/business.ts`. Validated env vars; missing or invalid values become launch blockers shown on `/admin` and marked on pages. Nothing is invented.
- **Policies:** privacy, terms, cookie policy (an inventory table from `src/lib/legal/cookie-inventory.ts`), refunds and donations, contact, about, accessibility, and the new `/privacy-choices`. All describe the implemented app and are marked "Draft, pending legal review", with the effective date shown once set.
- **Consent:** `src/lib/consent.ts` and `src/components/legal/consent.tsx` provide the banner, preferences, `ConsentGate` and `useConsent`.
  - The `POST /api/consent` endpoint stores a `ConsentRecord` (policy version, choice, time; no IP).
  - The `sd_consent` cookie lasts 1 year.
  - Withdrawing a granted category reloads the page.
  - A "Privacy choices" footer link gives a persistent way back.
- **Contact:** `src/lib/contact/*`, `src/components/legal/contact-form.tsx` and `POST /api/contact`.
  - SMTP via `nodemailer` (new dependency, MIT-0), plain text only; never stored.
  - A honeypot, 5 per hour per IP, and a required privacy acknowledgement (no marketing consent).
  - The form is shown only when SMTP is configured.
- **UPI:** `src/components/legal/support-section.tsx` is shown after a completed reveal and on the refunds page.
  - It's a `upi://pay` link with no amount, plus the UPI ID to copy.
  - It states the recipient, that support is voluntary, that it has no gameplay effect, that it isn't tax-deductible, and that payments can't be verified.
  - There is no server route.

### Database

- **Migration `20261014000000_consent_record`:** adds the `ConsentRecord` table only.

### Configuration

- **`.env.example`:** adds `OPERATOR_NAME`, `OPERATOR_ADDRESS`, `SUPPORT_EMAIL`, `SUPPORT_PHONE`, `GRIEVANCE_OFFICER_NAME`, `GRIEVANCE_EMAIL`, `GOVERNING_LAW` and `POLICY_EFFECTIVE_DATE`.
- **Existing variables reused:** `UPI_*` and `SMTP_*`.

### Privacy and security

- **New data:** consent records only when an optional category is in use (none today). Contact messages are relayed by email, not stored.
- **Abuse limits:** consent and contact are rate limited per IP hash.
- **Guards on both endpoints:** JSON only, same origin, a size cap (20 kB) and strict schemas.

### Files

New:

- `src/lib/server/business.ts`
- `src/lib/consent.ts`
- `src/lib/legal/cookie-inventory.ts`
- `src/lib/contact/{service,topics}.ts`
- `src/lib/forms/handlers.ts`
- `src/app/api/{consent,contact}/route.ts`
- `src/app/privacy-choices/page.tsx`
- `src/components/legal/{consent,contact-form,support-section,operator-fact}.tsx`
- `prisma/migrations/20261014000000_consent_record/`
- `tests/unit/legal/{business,consent,contact,pages}.test.*`
- `tests/integration/forms.test.ts`
- this report

Modified:

- `prisma/schema.prisma`
- policy and info pages: `src/app/{privacy-policy,terms,cookie-policy,refund-policy,contact,about,accessibility}/page.tsx`
- `src/app/layout.tsx` (banner)
- `src/app/spin/page.tsx`
- `src/components/spin/spin-experience.tsx` (support section)
- `src/components/spin/use-sound.ts` (exported key)
- `src/components/layout/document-page.tsx` (effective date)
- `src/config/site.ts` (footer link)
- `src/app/admin/(console)/page.tsx` (launch readiness)
- `package.json`, `package-lock.json` (`nodemailer`, `@types/nodemailer`)
- `.env.example`
- `tests/e2e/routes.ts`
- `tests/integration/migration.test.ts`
- docs: `API.md`, `DECISIONS.md`, `IMPLEMENTATION_PLAN.md`, `LEGAL_COMPLIANCE_CHECKLIST.md`, `PHASE_GATES.md`, `PRIVACY_DATA_MAP.md`, `TEST_REPORT.md`

## 4. Testing evidence

| Command                                                                           | Result                                                                                                                  |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `git diff --check`, `npm run format:check`, `npm run lint`, `tsc` (app and tests) | PASS                                                                                                                    |
| `npx vitest run`                                                                  | **480/480**                                                                                                             |
| `npm run test:integration`                                                        | **144/144**                                                                                                             |
| `next build` (isolated copy)                                                      | PASS                                                                                                                    |
| curl against `next start`                                                         | 8 legal pages return 200; no support section on `/spin`; no external scripts; no consent banner; no `Set-Cookie` on `/` |
| `npm audit`                                                                       | 11, unchanged                                                                                                           |

**Failures and fixes:**

- **Real defect found:** an `async` ad script stayed in `<head>` after consent was withdrawn (React 19 hoisting). Fixed by reloading the page on withdrawal, with a test.
- **Test-only fixes:**
  - a threshold aligned with the routes spec (150 characters)
  - an `it.each` signature
  - a lint rule on a sync `<script>` test fixture

**Not run:**

- Playwright, and any browser.
- Real SMTP delivery: no credentials, so delivery is tested with a fake mailer only.
- Real UPI app behaviour.

## 5. Manual verification checklist

| #   | Steps                                                                                        | Expected                                                                                                                                                                                   |
| --- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Visit each footer policy link                                                                | Each page loads, is marked "Draft, pending legal review", and shows "not yet published (required before launch)" for missing operator details                                              |
| 2   | Set the `OPERATOR_*` variables in `.env.local`, restart                                      | Values appear on Privacy, Terms, Contact and About; `/admin` → Launch readiness lists only what's still missing                                                                            |
| 3   | No `UPI_*` set: finish a character                                                           | No "Enjoyed your character?" section                                                                                                                                                       |
| 4   | Set a valid `UPI_ID` (handle@provider) and `UPI_RECIPIENT_NAME`, restart, finish a character | The section appears; "Support via UPI" opens your UPI app (phone) with no preset amount; "Copy UPI ID" copies it; nothing claims a payment happened                                        |
| 5   | An invalid `UPI_ID` (e.g. `abc`)                                                             | The section stays hidden; `/admin` lists "Invalid value for UPI_ID"                                                                                                                        |
| 6   | `/privacy-choices` today                                                                     | "No optional cookies or trackers are in use"                                                                                                                                               |
| 7   | Set `NEXT_PUBLIC_ADS_ENABLED=true` (dev only), restart                                       | A banner with equal "Reject non-essential" and "Accept all"; your choice hides it; `/privacy-choices` shows Advertising unchecked by default; withdrawing after accepting reloads the page |
| 8   | Contact page without SMTP                                                                    | "The contact form isn't available" plus the support email if set                                                                                                                           |
| 9   | With SMTP configured: send a message containing `<b>bold</b>`                                | Arrives as plain text showing the literal tags; a 6th message in an hour is refused                                                                                                        |

## 6. Outstanding work

**Launch blockers (operator):**

- Set the operator legal name, address, support email, grievance officer and email, governing law, and the policy effective date.
- Have counsel review all policies; age requirements are deliberately left open.
- Verify the UPI ID belongs to the operator, and get tax advice.

**Nice to have:**

- A UPI QR code for desktop users (deferred: new dependency).
- Name the SMTP provider in the privacy policy once chosen.

**Retention:**

- `ConsentRecord`, `ModerationReport` and `AuditEvent` have no retention limit yet. Define one with counsel.

**Carried over:** see the Phase 4A and Phase 6 reports.

## 7. Handoff

- **Ready for review:** yes, for implementation. Not launch-ready: operator details and legal review are outstanding.
- **Can dependent phases proceed?** Yes. Phase 8 (security, accessibility, performance) and Phase 9 (ads, which uses `ConsentGate`) can proceed.
- **Decisions needed from you:** the operator details themselves (values only you can provide), and engaging legal review. Neither blocks further implementation.

## Report history

- 2026-10-10: created.
