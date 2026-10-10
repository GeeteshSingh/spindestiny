# Phase 12 — Spin Events, Reaction Engine and Reel Rendering

> Report created 2026-10-10. All changes **uncommitted**. Nothing deployed or published.

## 1. Phase summary

| Item         | Detail                                                                                                                                                                                           |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Phase        | 12: spin-to-reel event recording, reaction engine, video rendering (`instructions.md`, Phase 12)                                                                                                 |
| Objective    | Turn a completed character into an original vertical video built from authoritative server events, never from a screen recording                                                                 |
| Status       | Implemented and tested without a browser. **A real MP4 has not been rendered:** Remotion needs headless Chrome, which the owner's browser restriction rules out here. That is a manual step      |
| Decision     | ADR-031; owner decisions of 2026-10-10: Remotion, Vercel Blob                                                                                                                                    |
| Migration    | `20261015000000_spin_events_reel_renders`: additive (2 tables, 2 enums, CHECKs, an immutability trigger). No existing row changes                                                                |
| Dependencies | Phases 3 (sessions), 4A (reveal order, reactions, Antihero), 6 (admin, audit), 11 (cron)                                                                                                         |
| Assumptions  | The worker runs on a separate host (not Vercel functions). Reels are made only on admin request (selection policy and auto-queueing are Phase 13). Characters from before this phase get no reel |

## 2. Acceptance criteria

| Criterion                                                           | Status                                      | Evidence                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The same event sequence can recreate the same character facts       | **PASS**                                    | `replayEvents` rebuilds the character from the log alone and checks it against the rules and the stored row. Unit: 40 seeds and every alignment and path. Integration: logs written through the real API (normal, skip-to-end, Antihero) replay to the stored row        |
| Event order is preserved                                            | **PASS**                                    | Gap-free `seq` assigned under the session row lock; unique `(session, seq)` and `(session, dedupeKey)`. Integration: 6 concurrent and repeated reveals produce one event; an out-of-order reveal records nothing. Replay rejects out-of-order v2 logs                    |
| Failed renders can be retried safely                                | **PASS**                                    | Backoff 1/5/15 min, 3 attempts, then `FAILED` and an audited admin retry. A lease takeover after a crash, with a fenced stale completion. Integration tests for each                                                                                                     |
| Duplicate render requests do not create uncontrolled duplicate jobs | **PASS**                                    | Unique (character, template version). 5 concurrent requests → 1 job; repeats → `exists`                                                                                                                                                                                  |
| The website continues working if the renderer is unavailable        | **PASS**                                    | Separate worker process. Integration: a broken renderer leaves the job queued while new sessions complete. Build traces: no Remotion code in any website function                                                                                                        |
| Every video uses the correct character data                         | **PASS** (data) / **NOT VERIFIED** (pixels) | The script is built only from a verified replay that matches the stored row (unit, 30 seeds; integration). Frame component tests check the hook, the landing values, the card stats, traits, score, verdict and closing against it. The rendered MP4 hasn't been watched |
| Assets and audio have documented usage rights                       | **PASS**                                    | `ASSET_LICENSES.md`: generated sound effects (script in repo, deterministic), the site's OFL fonts, original crest, original text, Remotion licence terms                                                                                                                |

Brief items beyond the criteria:

| Item                                                                                                                   | Status                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Versioned event model with session, sequence, type, offset, wheel, outcome, attributes, rules version and character id | Done (`SpinEvent`, payload `version` 1)                                                                                                                                                                                                                                                                                                                                                                 |
| Event types                                                                                                            | Recorded: `GENERATION_STARTED`, `ATTRIBUTE_REVEALED`, `ANTIHERO_PATH_CHOSEN`, `CHARACTER_REVEALED`, `CHARACTER_REACTION_SELECTED`, `VIDEO_RENDER_REQUESTED`/`COMPLETED`/`FAILED`. **Not recorded:** `WHEEL_SPIN_STARTED`/`COMPLETED`. They are client animations the server never observes, and recording client claims would not be authoritative. A reveal is the server's "spin completed" (ADR-031) |
| No unnecessary personal information                                                                                    | Done. Payloads hold game facts only (test asserts no IP, token, cookie, email)                                                                                                                                                                                                                                                                                                                          |
| Reaction engine: thresholds, rules with trigger, priority, templates and fallback, categories, history and cooldown    | Done. All 9 requested categories plus alignment rules; cooldown over the last 20 reels                                                                                                                                                                                                                                                                                                                  |
| Optional AI provider with timeout, length limit, validation and fallback                                               | Interface and guard done and tested; **no provider configured** (none is required)                                                                                                                                                                                                                                                                                                                      |
| Composition: intro, wheel spins, reveals, reactions, artwork, final card, closing, sound                               | Done (`ReelFrame`). Optional voiceover: not implemented (no voice source with clear rights)                                                                                                                                                                                                                                                                                                             |
| Reusable template system                                                                                               | `src/config/reel-template.ts` (versioned; pacing, colours, audio)                                                                                                                                                                                                                                                                                                                                       |
| Platform video specs                                                                                                   | Verified from Meta's reference (2026-10-10): MP4/H.264/AAC ≤ 48 kHz, 23–60 fps, 3 s–15 min, ≤ 300 MB, moov first. Worker settings: H.264, AAC 128 kbps, 8 Mbps, yuv420p, 30 fps, 1080×1920. **Output not verified** (no render)                                                                                                                                                                         |
| Storage, tracking fields, retry limits, retention, observability                                                       | Done. Object storage only; `ReelRender` tracks job id, character, template version, status, location, size, duration, timestamps, failure reason, eligibility; logs `reel_worker_step` / `reel_render_failed` / `reel_cleanup_storage_errors`; counts on `/admin`                                                                                                                                       |

## 3. Implementation details

- **Event recording** (`src/lib/reels/events.ts`, `src/lib/sessions/service.ts`):
  - `GENERATION_STARTED` is created atomically with the session.
  - `mutateSession` appends one event per new fact inside its existing `FOR UPDATE` transaction.
  - Game behaviour is unchanged: all pre-existing session, roulette and API tests pass.
- **Replay** (`replayEvents`, `matchesStoredCharacter`): fails closed, with a reason code.
- **Reactions:**
  - `src/config/reel-reactions.ts` holds the data: thresholds, 15 rules, hooks and fallbacks.
  - `src/lib/reels/reactions.ts` holds the triggers, selection, cooldown and the optional provider.
  - Per-wheel captions reuse the Phase 4A catalogue.
- **Script and timeline** (`src/lib/reels/script.ts`): the frozen `ReelScript`. Scenes run hook, 10 wheels, a longer alignment build-up, the Antihero choice, the card, the verdict, then the closing. Standard pace is ≈ 42 s and quick ≈ 31 s (+2 s for an Antihero).
- **Composition:**
  - `src/components/reel-video/reel-frame.tsx` is pure (script + frame). It has a slot strip using the site's spin easing, a landing pop, reaction captions, a build-so-far panel, an alignment flash, the card and the verdict.
  - Text stays out of the top 220 px and the bottom 380 px.
  - `remotion/` holds the entry, root and composition: fonts, plus sound cues from `src/lib/reels/sfx.ts`.
  - There are no default props, so a render without a real script fails.
- **Sound:** `scripts/generate-reel-sfx.mjs` → `remotion/public/sfx/*.wav` (4 KB, 19 KB, 124 KB), generated and deterministic.
- **Jobs** (`src/lib/reels/service.ts`):
  - functions: `requestRender`, `claimNextRender`, `completeRender`, `failRender`, `retryRender`, `cancelRender`, `cleanupRenders`, `renderSummary`
  - eligibility limits are in `PLATFORM_LIMITS`
- **Worker:**
  - `src/lib/reels/worker.ts` (`processNextRender`) holds the testable orchestration.
  - `scripts/reel-worker.ts` is the Remotion renderer, `ensureBrowser`, polling or `--once`, with graceful stop.
- **Storage** (`src/lib/reels/storage.ts`):
  - `BlobVideoStore`: public, random suffix, multipart above 50 MB.
  - `LocalVideoStore`: refuses path traversal.
  - Config comes from `REEL_STORAGE` / `BLOB_READ_WRITE_TOKEN` / `REEL_LOCAL_DIR`.
- **Admin API:**
  - `POST /api/admin/reels`
  - `POST /api/admin/reels/{id}/retry|cancel`
  - `GET /api/admin/reels/{id}/video` (Range, admin only)

  Request, retry and cancel are audited; mutations are same-origin and JSON only.

- **Moderation:** hiding cancels pending renders and revokes eligibility; un-hiding restores eligibility for in-limit videos.
- **Cron:** `/api/cron/cleanup` now also runs reel retention.
- **Logger:** `logWarning` accepts fixed non-personal context.

### Files

New:

- `prisma/migrations/20261015000000_spin_events_reel_renders/migration.sql`
- `src/lib/reels/{events,reactions,script,sfx,service,storage,worker}.ts`
- `src/config/{reel-reactions,reel-template}.ts`
- `src/components/reel-video/reel-frame.tsx`
- `remotion/{index.ts,root.tsx,composition.tsx}`, `remotion/public/sfx/{tick,land,impact}.wav`
- `scripts/{reel-worker.ts,generate-reel-sfx.mjs}`
- `src/app/api/admin/reels/route.ts`, `src/app/api/admin/reels/[id]/{retry,cancel,video}/route.ts`
- tests: `tests/unit/reels/{events,reactions,script,reel-frame,storage}.test.*`, `tests/integration/reels.test.ts`, `tests/helpers/reel-fixtures.ts`
- this report

Modified:

- `prisma/schema.prisma`
- `src/lib/sessions/service.ts`, `src/lib/admin/{service,handlers}.ts`, `src/lib/cron/handler.ts`, `src/app/api/cron/cleanup/route.ts`, `src/lib/server/log.ts`
- `src/app/admin/(console)/page.tsx`
- `tests/integration/migration.test.ts`
- `package.json` (Remotion ×4 pinned 4.0.534, `@vercel/blob` ^2.8.1; scripts `reel:worker`, `reel:sfx`), `package-lock.json`, `.gitignore` (`/.reels/`), `.env.example`
- docs: `DECISIONS.md` (ADR-031), `PHASE_GATES.md`, `IMPLEMENTATION_PLAN.md`, `TEST_REPORT.md`, `API.md`, `ARCHITECTURE.md`, `DEPLOYMENT.md`, `OPERATIONS_RUNBOOK.md`, `PRIVACY_DATA_MAP.md` (also corrected "bcrypt" to "scrypt"), `ASSET_LICENSES.md`

## 4. Testing evidence

| Command                                                                 | Result                                                                      |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `npx vitest run`                                                        | **603/603** (45 files; 85 new in `tests/unit/reels`)                        |
| `npm run test:integration` (throwaway DBs on 5434, test Redis on 6380)  | **170/170** (9 files; 19 new in `reels.test.ts`)                            |
| `npm run lint`, `npm run format:check`, `tsc` (app + tests)             | PASS (only the known stale `.next/types` message)                           |
| Migration: deploy on a throwaway DB, then `migrate diff --exit-code`    | PASS, no drift; throwaway DB dropped                                        |
| `@remotion/bundler` bundle of `remotion/index.ts` (webpack, no browser) | PASS; sound files included                                                  |
| `next build` (isolated copy)                                            | PASS; `/api/admin/reels*` listed; no Remotion package in any function trace |
| `npm audit --omit=dev` / `npm audit`                                    | 0 / 5 high (unchanged, dev-only)                                            |

**Failures found and fixed:**

1. **Integer overflow.** `SpinEvent.offsetMs` was `INTEGER`. A render event 30 days after a session overflowed it (integration test caught it), so it's now `BIGINT`. The migration had only ever been applied to throwaway databases.
2. **Migration file.** My first draft of the SQL dropped the `SpinEventType` enum line because of a wrong `sed` range. The throwaway DB showed the failure; the file was rebuilt and re-verified.
3. **Test bugs:**
   - an expired 8-hour admin session after a simulated 30 days;
   - `JSON.stringify` and BigInt.

**Not run:** an actual Remotion render (headless Chrome), a Blob upload (no token), watching or listening to a video, `ffprobe` of the output.

## 5. Manual verification checklist

| #   | Steps                                                                                                                                                                                      | Expected                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| 1   | `npm run db:migrate:prod` on your dev DB (additive migration), `npm run dev`, play one character to the end                                                                                | Game unchanged; `SpinEvent` rows for that session in Prisma Studio (13 for a Hero/Villain, 14 for an Antihero)    |
| 2   | Sign in to `/admin`, then in DevTools: `fetch("/api/admin/reels",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({characterId:"<id>"})}).then(r=>r.json())` | `{outcome:"queued"}`; repeating gives `exists`; `/admin` shows Queued 1. (Phase 14 adds buttons)                  |
| 3   | `npm run reel:worker -- --once` (first run downloads Chrome Headless Shell, ~100 MB)                                                                                                       | Log `reel_worker_step … succeeded`; file in `.reels/reels/`; `/admin` shows Rendered 1                            |
| 4   | Open `/api/admin/reels/<renderId>/video` while signed in                                                                                                                                   | The video plays: hook, 11 spins landing on that character's real values, reactions, card, verdict, closing        |
| 5   | `ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,sample_rate -show_entries format=duration,size <file>`                                                         | h264 1080×1920 30/1, aac ≤ 48000, ≈ 42 s, size ≪ 300 MB. `ffprobe -v trace <file> 2>&1 \| grep -m2 "type:'moov'\\ | type:'mdat'"` shows moov before mdat |
| 6   | Hide that character in `/admin/characters`                                                                                                                                                 | Its render becomes ineligible; the next cron run deletes the file                                                 |
| 7   | Optional (production storage): connect a Blob store, set `REEL_STORAGE=blob`, rerun steps 2–4                                                                                              | `videoUrl` is a `…blob.vercel-storage.com` URL; preview works after adding the origin to `MEDIA_ALLOWED_ORIGINS`  |

## 6. Outstanding work

- **Your manual render** (steps 3–5): the only way to verify the video, audio and fonts.
- **Blob credentials:** `BLOB_READ_WRITE_TOKEN` when you connect a store.
- **Worker hosting:** choose a host. Any small VM, or a scheduled job runner with Node 22, running `npm run reel:worker -- --once`.
- **Phase 13:** candidate selection and auto-queueing, publishing states, Instagram.
- **Phase 14:** the admin queue UI (preview, approve, retry, history, settings).
- **Possible later:**
  - private Blob with presigned URLs;
  - a voiceover with clear rights;
  - an AI commentary provider (the interface is ready; it would need your choice and a key).

## 7. Handoff

- **Ready for review:** yes. The only unverified criterion is the rendered output itself (pixels and audio), which needs your manual run.
- **Can dependent phases proceed?** Yes. Phase 13 uses `ReelRender.eligible`, `videoUrl` (Blob) and the audit and event plumbing; Phase 14 uses the admin API and `renderSummary`.
- **Decisions needed:** none blocking. Optional: whether to add a voiceover or AI commentary later.

## Report history

- 2026-10-10: created.
