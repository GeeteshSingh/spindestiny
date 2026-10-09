# SpinDestiny — Legal Compliance Checklist

> Status: Phase 0 stub. Items verified against authoritative sources before each phase.
> DRAFT — Not legal advice. Items marked [NEEDS REVIEW] require qualified legal counsel before launch.

## India — Digital Personal Data Protection Act 2023

| Item                                                | Status  | Notes                                               |
| --------------------------------------------------- | ------- | --------------------------------------------------- |
| Data fiduciary obligations assessed                 | PENDING | Operator must confirm applicability and obligations |
| Consent mechanism for data processing               | PENDING | Phase 7 implementation                              |
| Data principal rights (access, correction, erasure) | PENDING | Contact form + account deletion in Phase 7          |
| Grievance officer designation                       | PENDING | Operator to provide contact details                 |
| Cross-border data transfer rules                    | PENDING | Relevant if using non-India hosting                 |

## Consumer protection and e-commerce

| Item                                            | Status                   | Notes                           |
| ----------------------------------------------- | ------------------------ | ------------------------------- |
| Information disclosure (operator name, address) | PENDING — LAUNCH BLOCKER | Required on About/Contact pages |
| Terms of service covering game mechanics        | PENDING                  | Phase 7                         |
| Refund/donation policy                          | PENDING                  | Phase 7                         |

## Advertising

| Item                                       | Status      | Notes                        |
| ------------------------------------------ | ----------- | ---------------------------- |
| Ad network publisher eligibility verified  | NOT STARTED | Required before enabling ads |
| Ad network consent requirements documented | NOT STARTED | Required before enabling ads |
| No ads displayed before consent            | IMPLEMENTED | Ads disabled by default      |

## UPI / Payments

| Item                                            | Status                       | Notes                                    |
| ----------------------------------------------- | ---------------------------- | ---------------------------------------- |
| UPI ID verified and belongs to operator         | NOT STARTED — LAUNCH BLOCKER | Operator must configure before enabling  |
| Tax treatment of voluntary donations documented | NEEDS REVIEW                 | Operator to obtain tax advice            |
| No misleading donation claims                   | IMPLEMENTED                  | Donation section hidden until configured |

## Intellectual property

| Item                                 | Status      | Notes                                                                                                                        |
| ------------------------------------ | ----------- | ---------------------------------------------------------------------------------------------------------------------------- |
| All artwork original or licensed     | IN PROGRESS | Phase 1: original SVGs                                                                                                       |
| Fonts licensed for web use           | IN PROGRESS | Grenze and Atkinson Hyperlegible, SIL OFL 1.1 (`ASSET_LICENSES.md`); licence text to be bundled before launch                |
| No copyrighted franchise characters  | IN PROGRESS | Rules v1 option names and proposed name lists are original by design; generator not yet implemented                          |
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
