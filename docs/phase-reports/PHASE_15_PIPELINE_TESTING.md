# Phase 15 — End-to-End Automation Testing (Reel Pipeline)

> Report created 2026-10-10. All changes **uncommitted**. No video was rendered with Remotion, uploaded to Blob or published to Instagram.

## 1. Phase summary

| Item         | Detail                                                                                                                                                                                       |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phase        | 15: end-to-end automation testing of the reel pipeline (`instructions.md`, Phase 15)                                                                                                         |
| Objective    | Prove the 14 required behaviours through the real pipeline, using synthetic fixtures and mocked platform responses                                                                           |
| Status       | **14/14 scenarios pass.** Two safeguards the scenarios required were added (media validation, asset checklist), and two behaviours were tightened (auto-publish demotion, rare-pet reaction) |
| Decision     | ADR-034                                                                                                                                                                                      |
| Migrations   | None                                                                                                                                                                                         |
| Dependencies | Phases 12–14                                                                                                                                                                                 |

## 2. Acceptance criteria (required scenarios)

All PASS in `tests/integration/reel-pipeline.test.ts`; output is recorded in `TEST_REPORT.md`.

| #   | Scenario                                            | Status                                            | How it's proven                                                                                                                                                                       |
| --- | --------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Weak stats → sarcastic reaction                     | **PASS**                                          | A real weak character played through the API: the verdict comes from the "extremely weak" rule's lines, and the weakest stat's caption from its low band's lines                      |
| 2   | High stats → praising reaction                      | **PASS**                                          | A Legendary character: the "overpowered" verdict; the strongest stat's caption from its high band's lines                                                                             |
| 3   | Rare pet + weak stats → contextual reaction         | **PASS**                                          | The "pet carries the team" verdict naming the actual companion (rule widened to rare companions)                                                                                      |
| 4   | Final video matches authoritative data              | **PASS** (frames) / **NOT VERIFIED** (MP4 pixels) | The real `ReelFrame` rendered at every landing, the card and the closing: each wheel's stored value in recorded order, name, score, all stats and traits, the Antihero path, the site |
| 5   | Renderer outage doesn't break gameplay              | **PASS**                                          | Renderer down for all attempts: other visitors play, view characters and leaderboards; the job ends `FAILED`; nothing stored or queued                                                |
| 6   | Duplicate events → no duplicate reels               | **PASS**                                          | Concurrent repeat reveals and completes add no events; 5 concurrent render requests plus 2 auto-render runs → 1 job, 1 request event                                                  |
| 7   | Invalid media rejected before publishing            | **PASS**                                          | A not-fast-start VP9 file → `invalid_media`, never uploaded, not selectable, manual queueing refused, zero Instagram calls                                                            |
| 8   | Upload processing delay handled                     | **PASS**                                          | 3 × `IN_PROGRESS` then `FINISHED`: polls ≥ 60 s apart; one publish, only after `FINISHED`                                                                                             |
| 9   | Invalid credentials → no false success              | **PASS**                                          | An auth error pauses: no `PUBLISHED`, no media id, no "published" audit; the credential check returns an error (not ok); the dashboard shows paused                                   |
| 10  | Duplicate publish request doesn't republish         | **PASS**                                          | After publishing: approve, retry and queue refused; concurrent steps, a day later and reselection → still 1 container and 1 publish                                                   |
| 11  | Approval-required blocks unapproved videos          | **PASS**                                          | 2 queued reels, 48 simulated hours of publisher steps → zero Instagram calls                                                                                                          |
| 12  | Disabling auto-publish stops new automatic attempts | **PASS**                                          | Auto-approved reel returned to review on switch-off (audited); no new containers; later selection not auto-approved                                                                   |
| 13  | Private visitor data never in published videos      | **PASS**                                          | Distinct IP, user agent, cookie token, token hash, idempotency key and session id appear nowhere in the script, frames, publication or Instagram payload; script keys allow-listed    |
| 14  | Unlicensed/unapproved assets rejected               | **PASS**                                          | Unlisted music file and replaced sound effect rejected by the checklist; the repo passes                                                                                              |

## 3. Implementation details

- **`src/lib/reels/media.ts`:** an MP4 box inspector. The worker validates before storing and uses the file's own duration.
- **`src/config/asset-manifest.ts`, `src/lib/reels/assets.ts`, `scripts/check-assets.ts`:** the asset checklist (`npm run assets:check`). The worker exits on failure.
- **`src/lib/publishing/service.ts`:** auto-approved publications return to review when automatic publishing is switched off. The state machine allows `APPROVED → PENDING_REVIEW`.
- **`src/lib/reels/reactions.ts`:** the pet rule includes rare companions.
- **Tests:**
  - `tests/integration/reel-pipeline.test.ts` (the 14 scenarios)
  - `tests/unit/reels/{media,assets}.test.ts`
  - `tests/helpers/mp4.ts` (synthetic MP4 boxes)
  - existing fake renderers now write valid synthetic MP4s; the out-of-limits test now expects rejection
- **`vitest.integration.config.ts`:** adds the React plugin, so the pipeline test can render the composition.

### Files

New:

- `src/lib/reels/{media,assets}.ts`, `src/config/asset-manifest.ts`, `scripts/check-assets.ts`
- `tests/integration/reel-pipeline.test.ts`, `tests/unit/reels/{media,assets}.test.ts`, `tests/helpers/mp4.ts`
- this report

Modified:

- `src/lib/reels/{worker,reactions}.ts`, `src/lib/publishing/{service,state}.ts`
- `scripts/reel-worker.ts`, `package.json` (`assets:check`), `vitest.integration.config.ts`
- `tests/integration/{reels,publishing,reel-admin}.test.ts`
- docs: `DECISIONS.md` (ADR-034), `PHASE_GATES.md`, `IMPLEMENTATION_PLAN.md`, `TEST_REPORT.md`, `ASSET_LICENSES.md`, `OPERATIONS_RUNBOOK.md`, `LAUNCH_CHECKLIST.md`

## 4. Testing evidence

| Command                                             | Result                                 |
| --------------------------------------------------- | -------------------------------------- |
| `vitest … reel-pipeline.test.ts --reporter=verbose` | **14/14** (output in `TEST_REPORT.md`) |
| `npx vitest run`                                    | **655/655** (50 files)                 |
| `npm run test:integration`                          | **206/206** (12 files)                 |
| `npm run assets:check`                              | passed (5 assets)                      |
| Fresh-copy `tsc` (app, tests), lint, format         | clean                                  |
| `next build` (isolated copy)                        | PASS                                   |

**Found while writing the scenarios, and fixed:**

1. **Fake renderers.** Earlier tests' renderers wrote placeholder bytes, which the new validator correctly rejects. They now write valid synthetic MP4 structures.
2. **Too-short videos.** These used to become "rendered but not publishable"; they are now rejected before storage. The test was updated to the stricter behaviour.
3. **Loose caption check.** The first draft of scenario 1 checked the per-wheel caption too loosely. It now requires the exact catalogue lines for the stat's band; scenario 2 got the same check.

## 5. Manual verification checklist

The scenarios can't cover these without a browser or credentials:

| #   | Steps                                                                               | Expected                                                                                                                   |
| --- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 1   | `npm run assets:check`                                                              | "Asset checklist passed (5 assets)."                                                                                       |
| 2   | Render a real reel (`npm run reel:worker -- --once`) after playing a weak character | The worker accepts the file (no `invalid_media`); the video's verdict is sarcastic and its values match the character page |
| 3   | `ffprobe` the file (Phase 12 report, step 5)                                        | H.264 1080×1920, AAC, moov first, ≈ 42 s                                                                                   |
| 4   | Drop any `.mp3` into `remotion/public/` and start the worker                        | It refuses to start (`asset_check_failed`); remove the file afterwards                                                     |
| 5   | With Instagram configured: approve one reel and let it publish                      | Published once; the permalink works; nothing else posts                                                                    |

## 6. Outstanding work

- A real render, Blob upload and Instagram publication (credentials; browser restriction lifted for headless Chrome).
- Browser E2E (Playwright) for the site and the admin pages: written, never run.

## 7. Handoff

- **Ready for review:** yes.
- **Next:** the final readiness review (`docs/phase-reports/FINAL_READINESS_REVIEW.md`).
- **Decisions needed:** none for this phase.

## Report history

- 2026-10-10: created.
