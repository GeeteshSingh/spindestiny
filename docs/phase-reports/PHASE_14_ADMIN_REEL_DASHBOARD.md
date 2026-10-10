# Phase 14 — Admin Dashboard and Content Operations

> Report created 2026-10-10. All changes **uncommitted**. Nothing deployed or published.

## 1. Phase summary

| Item         | Detail                                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Phase        | 14: admin dashboard for the video pipeline (`instructions.md`, Phase 14)                                                             |
| Objective    | Let an administrator run the reel pipeline (inspect, approve, reject, retry, review status, configure) without touching the database |
| Status       | Implemented; verified with component, integration and HTTP smoke tests. **Real-browser use not verified** (owner restriction)        |
| Decision     | ADR-033                                                                                                                              |
| Migration    | `20261017000000_reaction_thresholds`: one nullable column on `PublishingSettings`                                                    |
| Dependencies | Phases 6 (admin auth, audit), 12 (renders), 13 (publishing APIs)                                                                     |

## 2. Acceptance criteria

| Criterion                                                                                                                                                            | Status                                                           | Evidence  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | --------- |
| An administrator can inspect a generated video, approve or reject it, retry a failed render and review publication status without manipulating the database manually | **PASS** (logic, server, HTML) / **NOT VERIFIED** (in a browser) | See below |

Evidence for the criterion:

- **Integration** (`tests/integration/reel-admin.test.ts`): the whole journey through the admin API and read models, all audited:
  1. make a reel;
  2. the render fails, the dashboard shows why, the admin retries;
  3. preview, reaction text and download;
  4. queue, then approve or reject;
  5. the published reel appears in the history with its permalink.
- **Component tests:** every control.
- **HTTP smoke test** of the production build: pages 200 for an admin and 307 otherwise.

Brief checklist:

| Item                                                     | Where                                                                                               | Status                                   |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Recent generation sessions                               | "Recent sessions" (time, status, wheels, character link)                                            | Done; no visitor or session identifiers  |
| Interesting candidate characters                         | "Interesting characters" (pre-render score and reasons, Make reel)                                  | Done                                     |
| Render queue                                             | "Render queue and failures" (status, attempts, lease, retry/cancel)                                 | Done                                     |
| Video preview                                            | `<video>` from the admin-only video route, in the queue, ready list and detail page                 | Done; playback NOT VERIFIED in a browser |
| Reaction text preview                                    | Hook, all 11 per-wheel lines, Antihero line, verdict                                                | Done                                     |
| Download button                                          | `?download=1` (attachment, or the Blob download)                                                    | Done (header verified)                   |
| Approve, reject and retry actions                        | Publications (approve, reject, cancel, retry) and renders (retry, cancel)                           | Done                                     |
| Instagram publishing status                              | "Publishing status": why it is or isn't active, account hint, credential check, quota, pause/resume | Done                                     |
| Publication history                                      | Status, times, attempts, last error, Instagram link                                                 | Done                                     |
| Failed-job diagnostics                                   | Last error on renders and publications; per-render event history (attempt and reason)               | Done                                     |
| Configurable reaction thresholds                         | Settings form → validated, audited override                                                         | Done                                     |
| Template version                                         | Status panel and render detail (version and pace)                                                   | Done                                     |
| Daily publication limits                                 | Settings form; "published in 24 h: n of limit"                                                      | Done                                     |
| Auto-publishing enable/disable control                   | Mode radio with a typed confirmation to enable; pause button                                        | Done (server gate from Phase 13)         |
| Authentication and authorisation for every operation     | Pages: middleware + `requireAdmin()`; APIs: admin session, same origin, JSON                        | Done                                     |
| No internal events, session ids or sensitive logs public | Admin-only pages; read models omit ids and payloads (tested)                                        | Done                                     |
| All actions auditable                                    | Every button calls an audited API                                                                   | Done                                     |

## 3. Implementation details

- **Read models** (`src/lib/admin/reels-dashboard.ts`):
  - `reelDashboard(db, instagramConfig, now)`
  - `renderDetail(db, id)`, which shows render events filtered by render id and reduced to type, time and short reason
- **Views** (`src/components/admin/reel-dashboard.tsx`): `ReelDashboardView`, `RenderDetailView`, `ReactionPreview`. Presentational: the pages load the data.
- **Client controls** (`src/components/admin/reel-actions.tsx`):
  - `ApiActionButton` (optional confirm; shows the server's refusal)
  - `CheckCredentialsButton` (shows the account and quota)
  - `PublishingSettingsForm` (mode radio; confirmation field only when switching on auto-publish; numbers; thresholds sent only when changed; restore defaults)
- **Pages:** `src/app/admin/(console)/reels/page.tsx`, `src/app/admin/(console)/reels/[id]/page.tsx`, plus a "Reels" link in the admin nav.
- **Thresholds** (`src/lib/reels/thresholds.ts`): a zod schema with ranges and ordering. `effectiveThresholds` falls back to the defaults; `loadThresholds` is used by `scriptFor` (reactions and cooldown) and by pre-render scoring.
- **Download:** `?download=1` on the video route.
- **Publishing needs a public video.** Selection, queueing and approval refuse non-https (local-disk) videos with a clear message. The dashboard labels them "stored locally (download only)".

### Files

New:

- `prisma/migrations/20261017000000_reaction_thresholds/migration.sql`
- `src/lib/reels/thresholds.ts`, `src/lib/admin/reels-dashboard.ts`
- `src/components/admin/{reel-dashboard,reel-actions}.tsx`
- `src/app/admin/(console)/reels/page.tsx`, `src/app/admin/(console)/reels/[id]/page.tsx`
- tests: `tests/unit/admin/reel-dashboard.test.tsx`, `tests/integration/reel-admin.test.ts`
- this report

Modified:

- `prisma/schema.prisma`
- `src/lib/reels/service.ts` (thresholds), `src/lib/publishing/service.ts` (thresholds in settings and scoring; public-video rule; `scoreCharacterRow`), `src/lib/admin/handlers.ts` (thresholds, download, messages)
- `src/components/admin/admin-actions.tsx` (exported `send`), `src/app/admin/(console)/layout.tsx` (nav)
- `tests/integration/migration.test.ts`
- docs: `DECISIONS.md` (ADR-033), `PHASE_GATES.md`, `IMPLEMENTATION_PLAN.md`, `TEST_REPORT.md`, `API.md`, `OPERATIONS_RUNBOOK.md`

## 4. Testing evidence

| Command                                   | Result                                                |
| ----------------------------------------- | ----------------------------------------------------- |
| `npx vitest run`                          | **638/638** (48 files; 10 new)                        |
| `npm run test:integration`                | **192/192** (11 files; 4 new)                         |
| Migration + drift check on a throwaway DB | PASS                                                  |
| `next build` (isolated copy)              | PASS (after one transient Google Fonts fetch failure) |
| HTTP smoke test of `next start` (curl)    | PASS; see `TEST_REPORT.md`                            |
| Lint, format, `tsc`                       | PASS (stale `.next/types` message only)               |

**Failures found and fixed:**

1. **Publishing a local-disk video.** Approving one was possible and would only have been cancelled at publish time. It's now refused up front with an explanation, and the dashboard hides "Send to review" for such videos.
2. **Test bugs:** two (a regex; an expired admin session in a long simulated time span).

**Not run:** any real browser (video playback, layout at 320 px / 200%, keyboard and screen reader).

## 5. Manual verification checklist

| #   | Steps                                                                                               | Expected                                                                             |
| --- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 1   | `npm run db:migrate:prod` (additive), `npm run dev`, sign in, open **Reels**                        | Every section renders; status explains why publishing is off                         |
| 2   | Play a character on `/spin`, then **Make reel** on it under "Interesting characters"                | It appears in "Render queue" as queued                                               |
| 3   | `npm run reel:worker -- --once`                                                                     | The video appears under "Rendered videos"; play it and use **Download MP4**          |
| 4   | Open the video's detail page                                                                        | Reaction text for all 11 wheels plus the verdict; render history                     |
| 5   | Stop Chrome mid-render, or set `REEL_STORAGE=blob` without a token, and run the worker              | A failed render with its last error; **Retry render** requeues it                    |
| 6   | Change "Low stat" to 20, save; make another reel                                                    | Saved; the audit log shows the before and after; the new reel's reactions reflect it |
| 7   | Choose **Automatic publishing** and save without typing the phrase                                  | Refused with a message                                                               |
| 8   | Keyboard only through the page; zoom 200%                                                           | All controls reachable and labelled; no horizontal scroll                            |
| 9   | With Blob and Instagram configured (Phase 13 steps): send a reel to review, approve, run the worker | History shows it published, with a working Instagram link                            |

## 6. Outstanding work

- Browser checks (items 1–9 above).
- Approving needs Blob storage, so local development can preview and download but not publish (intended).
- Optional later: pagination of the history beyond 30 items, and filters.

## 7. Handoff

- **Ready for review:** yes; the browser checks are pending.
- **Can dependent phases proceed?** Yes. Phase 15 tests the whole pipeline with mocks.
- **Decisions needed:** none.

## Report history

- 2026-10-10: created.
