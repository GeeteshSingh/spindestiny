# Phase 13 — Automated Reel Selection and Publishing

> Report created 2026-10-10. All changes **uncommitted**. Nothing published: **no Instagram credentials exist**, and every Instagram behaviour was tested against a scripted fake of the official API.

## 1. Phase summary

| Item         | Detail                                                                                                                                                           |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phase        | 13: automated reel selection and publishing (`instructions.md`, Phase 13)                                                                                        |
| Objective    | Choose the best reels, queue them for review, and publish approved ones to the operator's Instagram account through Meta's official API, safely and exactly once |
| Status       | Implemented and verified without Instagram. **BLOCKED for real publishing** on Meta credentials (app, professional account, App Review, token)                   |
| Decision     | ADR-032                                                                                                                                                          |
| Migration    | `20261016000000_publishing`: additive (2 tables, 2 enums, CHECKs, a partial unique index)                                                                        |
| Dependencies | Phase 12 (renders, Blob URLs, eligibility), Phase 6 (admin, audit), Phase 11 (cron)                                                                              |
| Assumptions  | Instagram API with Instagram Login (not the Facebook Page flow); one operator account; long-lived token in env vars with manual rotation                         |

## 2. Acceptance criteria

| Criterion                                                    | Status   | Evidence (`tests/integration/publishing.test.ts` unless noted)                                                                                                                                                                    |
| ------------------------------------------------------------ | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A render failure does not trigger a publishing request       | **PASS** | A failed render isn't selected; manual queueing is refused (`not_publishable`); zero Instagram calls. The publisher also re-checks the video and cancels instead of publishing                                                    |
| A duplicate job does not produce duplicate publication       | **PASS** | 3 concurrent selection runs → 1 publication; 5 concurrent publisher steps (twice) → 1 container, 1 publish; a second video of the same character refused by the service and by the DB's partial unique index                      |
| Invalid credentials fail safely                              | **PASS** | An auth error pauses all publishing with the reason recorded; the publication stays unpublished; later steps make no calls; failed or mismatched credential checks clear verification                                             |
| Processing delays are handled without premature publishing   | **PASS** | `media_publish` only after `FINISHED`; polled at most once a minute; after 10 min `IN_PROGRESS` a new container; after 3 → `FAILED`; never published meanwhile                                                                    |
| Publication status is recorded accurately                    | **PASS** | Media id and permalink come from the API. A lost publish response leaves `PROCESSING`; the next poll sees the container `PUBLISHED` and records it, with no second publish. Cancel is refused while the publisher holds the lease |
| Auto-publishing cannot be enabled accidentally               | **PASS** | Refused without the typed phrase, the env switch, a passed credential check and one verified publication; and while paused. Switching off or to MANUAL is immediate and needs no confirmation                                     |
| Manual mode remains usable without any Instagram integration | **PASS** | MANUAL with no config: nothing queued, nothing called, video still available. APPROVAL_REQUIRED without config: review works, the publisher stays idle (`not_configured`)                                                         |

Brief items beyond the criteria:

| Item                                                                                                                             | Status                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Selection by entertainment value, unusual combinations, pets and powers, reaction quality, render quality, duplicates, frequency | Done: deterministic score with reasons; similarity penalty; daily limit; bounded queue; never re-proposes a character                      |
| Not every character by default                                                                                                   | Done: threshold 40, queue ≤ 3 × the daily limit (default 1); auto-render off                                                               |
| State machine with failure, cancellation and retry                                                                               | Done (`src/lib/publishing/state.ts`, unit-tested)                                                                                          |
| Official API, minimal permissions, token server-side only                                                                        | Done in code (`graph.instagram.com` v25.0, 2 permissions, `Authorization` header). **App Review and the token: BLOCKED** (operator / Meta) |
| Verify API version, permissions, limits and video specs                                                                          | Done 2026-10-10 from Meta's documentation (ADR-031/032)                                                                                    |
| Expired tokens, rate limits, API failures, duplicate requests                                                                    | Done (pause / wait / retry or new container / leases and unique keys)                                                                      |
| Record publication id and status                                                                                                 | Done (`mediaId`, `permalink`, `publishedAt`, audit)                                                                                        |
| Modes MANUAL / APPROVAL_REQUIRED (default) / AUTO_PUBLISH                                                                        | Done                                                                                                                                       |
| Disable automatic publishing immediately                                                                                         | Done: pause, mode switch, or env switch (runbook)                                                                                          |
| Operator's account only; no visitor data; audit trail                                                                            | Done. Captions are tested free of visitor data; audit covers admin and system actions                                                      |
| Publish user-generated content only with permission                                                                              | Characters have no user-entered content. The draft terms now disclose social featuring; **counsel to confirm** (legal checklist item 6)    |
| Token refresh                                                                                                                    | **Not automated:** manual every ≤ 60 days (runbook). An expired token pauses safely                                                        |

## 3. Implementation details

- **Instagram client** (`src/lib/instagram/client.ts`):
  - `GraphInstagramClient`: verify, quota, container, status, publish, permalink.
  - 15 s timeouts, typed `InstagramError` kinds from Meta's error codes, short redacted messages.
  - `loadInstagramConfig` validates the env.
- **Selection** (`src/lib/publishing/selection.ts`, `src/config/publishing.ts`): score, similarity signature and caption (name, rarity, alignment, path, score, one verdict, the site, "Fictional character", `#SpinDestiny`).
- **Service** (`src/lib/publishing/service.ts`):
  - settings: get, update with the auto-publish gate, pause, resume, `checkCredentials`
  - `runSelection`: auto-render, then queue or auto-approve
  - review: `queueRender`, approve, reject, cancel, retry
  - `processNextPublication`: claim with lease → one step → conditional, lease-fenced save
- **Admin API:**
  - `POST /api/admin/publishing/settings`
  - `POST /api/admin/publishing/{check-credentials|pause|resume}`
  - `POST /api/admin/publications`
  - `POST /api/admin/publications/{id}/{approve|reject|cancel|retry}`
- **Cron:** `/api/cron/reels` runs selection daily at 03:47 UTC (added to `vercel.json`). `/api/cron/publish` is optional and unscheduled; it needs a plan that allows frequent crons. The render worker also runs up to 5 publisher steps per loop.
- **Integration with earlier phases:**
  - hiding a character cancels its pending or approved publications;
  - retention never expires a video under review or being published, and keeps render rows that have a publication record.
- **Terms (draft):** one sentence disclosing that characters may be featured in the operator's social videos.

### Files

New:

- `prisma/migrations/20261016000000_publishing/migration.sql`
- `src/config/publishing.ts`
- `src/lib/instagram/client.ts`
- `src/lib/publishing/{selection,service,state}.ts`
- `src/app/api/admin/publishing/settings/route.ts`, `src/app/api/admin/publishing/[action]/route.ts`
- `src/app/api/admin/publications/route.ts`, `src/app/api/admin/publications/[id]/[action]/route.ts`
- `src/app/api/cron/{reels,publish}/route.ts`
- tests: `tests/unit/publishing/{instagram-client,selection}.test.ts`, `tests/integration/publishing.test.ts`
- this report

Modified:

- `prisma/schema.prisma`
- `src/lib/admin/{handlers,service}.ts`, `src/lib/reels/service.ts`, `src/lib/cron/handler.ts`
- `scripts/reel-worker.ts`, `vercel.json`, `src/app/terms/page.tsx`, `.env.example`
- `tests/integration/migration.test.ts`
- docs: `DECISIONS.md` (ADR-032), `PHASE_GATES.md`, `IMPLEMENTATION_PLAN.md`, `TEST_REPORT.md`, `API.md`, `DEPLOYMENT.md`, `OPERATIONS_RUNBOOK.md`, `PRIVACY_DATA_MAP.md`, `LAUNCH_CHECKLIST.md`, `LEGAL_COMPLIANCE_CHECKLIST.md`

## 4. Testing evidence

| Command                                                         | Result                                      |
| --------------------------------------------------------------- | ------------------------------------------- |
| `npx vitest run`                                                | **628/628** (47 files; 25 new)              |
| `npm run test:integration`                                      | **188/188** (10 files; 18 new)              |
| Migration deploy + `migrate diff --exit-code` on a throwaway DB | PASS (after the fix below)                  |
| Lint, format, `tsc` (app + tests)                               | PASS (only the stale `.next/types` message) |

**Failures found and fixed:**

1. **Index drift.** The partial unique index caused permanent drift because Postgres stores `IN (…)` as `= ANY (ARRAY[…])`; it's now declared in that normalised form.
2. **Test expectation.** One unit test assumed a score cap of 100; the real maximum is 95. The test was corrected, not the code.

**Not run:**

- Any real Instagram call.
- A Meta App Review.
- A token refresh.
- The `/api/cron/*` routes on Vercel.

## 5. Manual verification checklist (after credentials exist)

| #   | Steps                                                                                                                                                      | Expected                                                                                                                               |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Set `INSTAGRAM_USER_ID` and `INSTAGRAM_ACCESS_TOKEN`; keep `INSTAGRAM_PUBLISHING_ENABLED=false`; `POST /api/admin/publishing/check-credentials`            | `200 {username, quota: {used, total: 100}}`; audit `publishing.credentials_check`                                                      |
| 2   | With `REEL_STORAGE=blob`, render one reel (Phase 12 steps), then `GET /api/cron/reels` with the cron secret (or `POST /api/admin/publications {renderId}`) | One `PENDING_REVIEW` publication with a caption you're happy with                                                                      |
| 3   | Approve it while `INSTAGRAM_PUBLISHING_ENABLED=false`; run the worker                                                                                      | Publication stays `APPROVED`; worker logs show no publish steps                                                                        |
| 4   | Set `INSTAGRAM_PUBLISHING_ENABLED=true` (deployment and worker); run the worker                                                                            | `UPLOAD_PENDING` → `PROCESSING` → `PUBLISHED` within a few minutes; `permalink` opens the reel on Instagram; it looks and sounds right |
| 5   | Run the worker again                                                                                                                                       | Nothing new is published                                                                                                               |
| 6   | Try `AUTO_PUBLISH` without the phrase, then with it                                                                                                        | Refused, then allowed (only after step 4)                                                                                              |
| 7   | Pause, then resume                                                                                                                                         | Steps report `paused`; then continue                                                                                                   |

## 6. Outstanding work

- **Your credentials and Meta's review:**
  - Instagram professional account;
  - Meta app with the Instagram API with Instagram Login, and its App Review;
  - long-lived token;
  - Vercel Blob store.
- **Counsel:** confirm the social-featuring disclosure in the terms and compliance with Meta's terms.
- **Later, optional:**
  - automatic token refresh (would need encrypted token storage);
  - a cover image (`cover_url`);
  - resumable uploads for very large files (not needed: our reels are a few MB).
- **Phase 14:** admin UI over these APIs (queue, preview, approve, settings, diagnostics).

## 7. Handoff

- **Ready for review:** yes. The code is complete and verified against mocks; real publishing is BLOCKED on credentials.
- **Can dependent phases proceed?** Yes. Phase 14 builds the admin screens on these endpoints and read models.
- **Decisions needed:** none blocking. Optional: the default daily limit (currently 1) and the selection threshold (currently 40) once you've seen real reels.

## Report history

- 2026-10-10: created.
