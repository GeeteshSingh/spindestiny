# SpinDestiny — Legal Compliance Checklist

> Status: updated in Phase 7 (2026-10-10). Implementation status only; legal sufficiency is NOT assessed here.
> DRAFT — Not legal advice. Items marked [NEEDS REVIEW] require qualified legal counsel before launch.

## India — Digital Personal Data Protection Act 2023

| Item                                                | Status                     | Notes                                                                                                                                      |
| --------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Data fiduciary obligations assessed                 | PENDING                    | Operator must confirm applicability and obligations                                                                                        |
| Consent mechanism for data processing               | IMPLEMENTED (needs review) | Consent only for optional categories (none active today); records policy version and time (`ConsentRecord`); withdraw on /privacy-choices  |
| Data principal rights (access, correction, erasure) | IMPLEMENTED (needs review) | Requests via contact form (SMTP) or support email; no visitor accounts to delete. Process and response times to be defined by the operator |
| Grievance officer designation                       | PENDING — LAUNCH BLOCKER   | `GRIEVANCE_OFFICER_NAME` / `GRIEVANCE_EMAIL`; shown as missing until set                                                                   |
| Cross-border data transfer rules                    | PENDING                    | Relevant if using non-India hosting                                                                                                        |

## Consumer protection and e-commerce

| Item                                            | Status                   | Notes                                                                                                                                               |
| ----------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Information disclosure (operator name, address) | PENDING — LAUNCH BLOCKER | Pages read `OPERATOR_*`; missing values are flagged on the pages and on /admin                                                                      |
| Terms of service covering game mechanics        | DRAFTED (needs review)   | /terms covers eligibility, fictional free play, published rules, moderation, IP, ads, donations, availability, liability, complaints, governing law |
| Refund/donation policy                          | DRAFTED (needs review)   | /refund-policy; no categorical refund claim; mistaken UPI payments handled case by case                                                             |

## Advertising

| Item                                       | Status      | Notes                        |
| ------------------------------------------ | ----------- | ---------------------------- |
| Ad network publisher eligibility verified  | NOT STARTED | Required before enabling ads |
| Ad network consent requirements documented | NOT STARTED | Required before enabling ads |
| No ads displayed before consent            | IMPLEMENTED | Ads disabled by default      |

## UPI / Payments

| Item                                            | Status                       | Notes                                                                                                                                                          |
| ----------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UPI ID verified and belongs to operator         | NOT STARTED — LAUNCH BLOCKER | Operator must configure before enabling                                                                                                                        |
| Tax treatment of voluntary donations documented | NEEDS REVIEW                 | Operator to obtain tax advice                                                                                                                                  |
| No misleading donation claims                   | IMPLEMENTED                  | Hidden unless a valid UPI ID and recipient are set; states recipient, voluntariness, no effect on gameplay, not tax-deductible, no payment verification; tests |

## Intellectual property

| Item                                 | Status      | Notes                                                                                                                        |
| ------------------------------------ | ----------- | ---------------------------------------------------------------------------------------------------------------------------- |
| All artwork original or licensed     | IN PROGRESS | Phase 1: original SVGs                                                                                                       |
| Fonts licensed for web use           | IN PROGRESS | Grenze and Atkinson Hyperlegible, SIL OFL 1.1 (`ASSET_LICENSES.md`); licence text to be bundled before launch                |
| No copyrighted franchise characters  | IN PROGRESS | Rules v1 option names and approved name lists are original by intent; not legally cleared until the pre-launch search        |
| Name and option search before launch | PENDING     | Search each given name, title–epithet pairing and trait option name for trademark/franchise conflicts (`docs/NAME_LISTS.md`) |
| Asset licenses documented            | PENDING     | `docs/ASSET_LICENSES.md`                                                                                                     |

## Age restrictions

| Item                       | Status       | Notes                                                  |
| -------------------------- | ------------ | ------------------------------------------------------ |
| Age restriction assessment | NEEDS REVIEW | Fantasy content; no gambling mechanics; no cash prizes |

## Open items requiring legal review before launch

1. DPDP Act compliance assessment
2. Age restriction requirements for the specific content type
3. Tax treatment of voluntary donations
4. UPI operator eligibility and merchant registration (if applicable)
5. Ad network terms compliance for game content category
6. Owner analytics (ADR-035): cookieless aggregate counting with country and referrer. Confirm that disclosure without consent is sufficient before `ANALYTICS_ENABLED=true`
7. Featuring generated characters in the operator's social videos (Phase 13): the draft terms disclose it. Confirm that this disclosure is sufficient, and that the reels comply with Meta's Platform Terms and Instagram's Community Guidelines and branded-content rules

## Phase 7 notes (2026-10-10)

- All policy pages are drafts marked "pending legal review" and show the effective date only when `POLICY_EFFECTIVE_DATE` is set.
- Age requirements in /terms are a placeholder for counsel's decision.
- The contact form sends plain-text email via SMTP. The SMTP provider is a processor and must be named in the privacy policy once chosen (currently described generically).
- The cookie inventory is tested against the cookie and storage names used in code.
- Nothing in this repository is legal advice.
