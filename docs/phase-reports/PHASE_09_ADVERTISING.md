# Phase 9 — Advertising Adapter

> Report created 2026-10-10. All changes **uncommitted**.

## 1. Phase summary

| Item         | Detail                                                                                                   |
| ------------ | -------------------------------------------------------------------------------------------------------- |
| Phase        | 9: disabled-by-default ad slots with consent gating                                                      |
| Objective    | An adapter ready for a real network, with nothing active, nothing faked, and gameplay independent of ads |
| Status       | Implemented; no ad network approved, so nothing renders in any current configuration                     |
| Decision     | ADR-030                                                                                                  |
| Dependencies | Phase 7 consent (`ConsentGate`, withdrawal reload); Phase 8 CSP ad-origin hook                           |
| Assumptions  | An AdSense-style tag format; the network, ids and approval come from the operator                        |

## 2. Acceptance criteria

| Criterion                                        | Status   | Evidence                                                                                                                                                                                                                          |
| ------------------------------------------------ | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_ADS_ENABLED=false`: zero ad scripts | **PASS** | `ad-slot.test.tsx`: disabled, incomplete, http or bad-id configs give `null`, an empty render and no script. Consent unknown or rejected: no slot and no script. Phase 10 HTTP check: no external scripts on the production build |
| Game completes normally without ad scripts       | **PASS** | `spin-experience.test.tsx` "advertising (Phase 9)": a full run completes with no ad slot or script. A timed-out ad collapses once without retries                                                                                 |

Original brief items:

| Requirement                        | Status                                                                                   |
| ---------------------------------- | ---------------------------------------------------------------------------------------- |
| Clearly labelled                   | PASS ("Advertisement" label and aria-label)                                              |
| Reserved space                     | PASS (250 px)                                                                            |
| No invented ids or placeholder ads | PASS (config validation; nothing renders without real ids)                               |
| Consent behaviour tested           | PASS (unit)                                                                              |
| Ad blocker                         | Unit: a script that never loads collapses the slot. Playwright scenario written, not run |
| Provider eligibility review        | NOT DONE (operator task)                                                                 |

## 3. Implementation details

- `src/lib/ads/config.ts` validates the four public variables.
- `src/components/ads/ad-slot.tsx` renders a consent-gated unit via `next/script` (`afterInteractive`), with an 8 s timeout, a single collapse and no retries.
- The slot is placed in `src/components/spin/spin-experience.tsx` after the reveal, above the card. It never blocks.
- `.env.example` adds `NEXT_PUBLIC_AD_SCRIPT_URL` and `NEXT_PUBLIC_AD_CLIENT`; `ADS_ALLOWED_ORIGINS` was added in Phase 8.
- No database or API changes. No new dependencies.

Files:

- New: `src/lib/ads/config.ts`, `src/components/ads/ad-slot.tsx`, `tests/unit/ads/ad-slot.test.tsx`, this report.
- Modified: `src/components/spin/spin-experience.tsx`, `tests/unit/components/spin-experience.test.tsx`, `.env.example`, and docs (`DECISIONS.md` ADR-030, `PHASE_GATES.md`, `IMPLEMENTATION_PLAN.md`, `TEST_REPORT.md`).

## 4. Testing evidence

- `npx vitest run tests/unit/ads tests/unit/components/spin-experience.test.tsx`: **32/32**.
- The full-suite, build and HTTP results are recorded with Phase 10.
- **Not run:** a real ad network (none configured); the Playwright ad-blocker and consent scenarios (`tests/e2e/consent.spec.ts`, written in Phase 10).

## 5. Manual verification checklist

| #   | Steps                                                                              | Expected                                                                         |
| --- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 1   | Default `.env.local` (ads off): finish a character                                 | No "Advertisement" block; DevTools → Network shows no ad requests                |
| 2   | Dev only: `NEXT_PUBLIC_ADS_ENABLED=true` without ids, restart                      | Still no ad block (incomplete config)                                            |
| 3   | With a real network's approved ids and `ADS_ALLOWED_ORIGINS`: reject on the banner | No ad, no ad requests                                                            |
| 4   | Same, accept                                                                       | The labelled block appears after the reveal; the character remains fully visible |
| 5   | Same, with an ad blocker                                                           | The block disappears within about 8 s; the game is unaffected                    |

## 6. Outstanding work

**Operator:**

- Choose and apply to an ad network; confirm its policies for this content and placement; configure the ids and `ADS_ALLOWED_ORIGINS`.
- Add the network to the cookie inventory and privacy policy (it's listed generically today).
- Get legal review of the consent requirements.

**Code:**

- A non-AdSense network would need its own unit component behind the same gate.

## 7. Handoff

- **Ready for review:** yes.
- **Can dependent phases proceed?** Yes.
- **Decision needed:** none until you choose an ad network.

## Report history

- 2026-10-10: created.
