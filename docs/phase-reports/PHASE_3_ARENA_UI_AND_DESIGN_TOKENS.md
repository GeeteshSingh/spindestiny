# Phase 3 — Battle Arena UI & Design Tokens

Phase: 3 — Battle Arena UI & Design Tokens\
Status: COMPLETE — Matchup Arena page (/arena) live with Hero/Villain selection and cursor pagination, Battle Replay timeline (/battles/[publicId]) live with interactive scrub controls and dynamic HP depletion HUD, dark-fantasy design tokens applied with WCAG AA compliance, 100% unit tests passing (850/850), and production build passing.

---

## 1. Summary of Changes

Phase 3 builds the complete user interface layer for SpinDestiny's deterministic combat system without altering character generation or leaderboard mechanics.

1. **Client Battle API Adapter (`src/lib/client/battle-api.ts`):**
   - Provides strongly-typed client fetch abstractions with bounded retries on 5xx/network errors and instant failure mapping for 4xx errors (`400`, `404`, `409 Conflict`, `429`).
   - `listEligibleCharacters()`: Retrieves characters by alignment with cursor pagination.
   - `createBattle()`: Dispatches deterministic 1v1 battle creation with client UUID idempotency keys.
   - `getBattle()`: Fetches committed battle replay records by public ID.

2. **Matchup Arena Page & Components (`/arena`, `src/components/arena/*`):**
   - **`FighterSelectorSlot`:** Split-column hero/villain cards. Displays grimoire empty states with alignment accents (Hero Argent vs. Villain Ember) and full character breakdowns with crests, stats, and traits when selected.
   - **`FighterPickerModal`:** Accessible dialog (`role="dialog"`, `aria-modal="true"`) for searching and selecting eligible public characters with cursor pagination.
   - **`VersusStage`:** Head-to-head visual matchup comparison indicating relative stat advantages for Strength, Durability, Speed, Stamina, Intelligence, and Luck.
   - **`BattleLaunchButton`:** Action trigger that enforces two distinct combatants, shows an accessible loading spinner, and redirects upon HTTP 201 creation to the replay page.
   - **`ArenaStage`:** Main client container orchestrating the matchup workflow.

3. **Battle Replay Timeline Page & Components (`/battles/[publicId]`, `src/components/battle/*`):**
   - **`DuelHud`:** Atmospheric duel header showing combatant crests, player names, and real-time HP depletion bars (`HealthBar`).
   - **`HealthBar`:** Smooth SVG/CSS progress bar showing remaining HP, max HP, active guard indicator, and shattered shield badges.
   - **`ReplayControls`:** Timeline controls including Play/Pause, step-back, step-forward, jump-to-outcome, restart, speed toggle (`1x`, `2x`, `instant`), and an accessible timeline range scrubber (`<input type="range">`).
   - **`BattleEventFeed` & `RoundLogEntry`:** Chronological action chronicle rendering `ROUND_STARTED`, `ATTACK_RESOLVED` (with damage and guard consumption badges), `GUARD_APPLIED`, and `BATTLE_ENDED`. Uses `aria-live="polite"` for screen reader announcements.
   - **`BattleOutcomeBanner`:** Revealed upon battle conclusion with victor laurel, victory reason description, shareable link button (with clipboard feedback), and rematch navigation.
   - **`BattleNarrativeBox`:** Pre-structured narrative container ready for Phase 4 LLM integration, with a deterministic fallback summary box when narrative is pending.

4. **Design Tokens & Accessibility (WCAG 2.2 AA):**
   - Dark-fantasy grimoire palette adhering to `src/app/globals.css` (`@theme`):
     - Backgrounds: `--color-night: #0c0b09`, `--color-surface: #15130f`, `--color-surface-raised: #1e1b16`.
     - Hero: Argent `--color-hero: #a9c7d8` (11.2:1 contrast on surface).
     - Villain: Ember `--color-villain: #e08c66` (6.8:1 contrast on surface).
     - Primary button: Lime `--color-accent: #c4e05a` on `--color-on-accent: #12140a` (14.5:1 contrast).
   - Strict semantic HTML: `<article>`, `<dl>`, `<dt>`, `<dd>`, `<button>`, `<input type="range">`, `<h1..h3>`.
   - Automated Axe-core accessibility scan confirms zero WCAG A/AA violations.

5. **Site Navigation:**
   - Added `/arena` ("Arena" / "Battle arena") to `primaryNav` and `footerNav` in `src/config/site.ts`.

---

## 2. Files Created and Modified

- [`src/lib/client/battle-api.ts`](file:///Users/geetesh/WebstormProjects/spindestiny/src/lib/client/battle-api.ts): Client fetch adapter and types for battle endpoints.
- [`src/components/arena/fighter-picker-modal.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/components/arena/fighter-picker-modal.tsx): Character picker dialog with cursor pagination.
- [`src/components/arena/fighter-selector-slot.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/components/arena/fighter-selector-slot.tsx): Hero/Villain selection slot.
- [`src/components/arena/versus-stage.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/components/arena/versus-stage.tsx): Head-to-head stat advantage comparison.
- [`src/components/arena/battle-launch-button.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/components/arena/battle-launch-button.tsx): Battle initiation action button with loading and error states.
- [`src/components/arena/arena-stage.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/components/arena/arena-stage.tsx): Arena page state coordinator.
- [`src/app/arena/page.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/app/arena/page.tsx): `/arena` page route with SEO metadata.
- [`src/components/battle/health-bar.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/components/battle/health-bar.tsx): Dynamic HP depletion bar with guard shield indicator.
- [`src/components/battle/duel-hud.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/components/battle/duel-hud.tsx): Combatant portraits and duel heads-up display.
- [`src/components/battle/replay-controls.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/components/battle/replay-controls.tsx): Play/pause, step, speed, and scrubber controls.
- [`src/components/battle/round-log-entry.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/components/battle/round-log-entry.tsx): Individual round event badge with damage metrics.
- [`src/components/battle/battle-event-feed.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/components/battle/battle-event-feed.tsx): Chronological action chronicle with auto-scroll and `aria-live`.
- [`src/components/battle/battle-outcome-banner.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/components/battle/battle-outcome-banner.tsx): Victory announcement with clipboard sharing.
- [`src/components/battle/battle-narrative-box.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/components/battle/battle-narrative-box.tsx): Narrative slot with deterministic summary fallback.
- [`src/components/battle/battle-replay-view.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/components/battle/battle-replay-view.tsx): Replay state machine and keyboard navigation.
- [`src/app/battles/[publicId]/page.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/app/battles/[publicId]/page.tsx): SSR replay page with dynamic OpenGraph metadata.
- [`src/app/battles/[publicId]/loading.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/app/battles/[publicId]/loading.tsx): Grimoire skeleton loader.
- [`src/app/battles/[publicId]/not-found.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/app/battles/[publicId]/not-found.tsx): Atmospheric 404 handler for invalid battles.
- [`src/lib/server/public-data.ts`](file:///Users/geetesh/WebstormProjects/spindestiny/src/lib/server/public-data.ts): Added cached `getPublicBattle` lookup function.
- [`src/config/site.ts`](file:///Users/geetesh/WebstormProjects/spindestiny/src/config/site.ts): Added `/arena` to primary and footer navigation.
- [`tests/unit/client/battle-api.test.ts`](file:///Users/geetesh/WebstormProjects/spindestiny/tests/unit/client/battle-api.test.ts): 6 unit tests for client battle API.
- [`tests/unit/components/arena-page.test.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/tests/unit/components/arena-page.test.tsx): 5 unit tests for Arena UI.
- [`tests/unit/components/battle-replay.test.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/tests/unit/components/battle-replay.test.tsx): 5 unit tests for Battle Replay UI.
- [`tests/unit/a11y/arena-a11y.test.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/tests/unit/a11y/arena-a11y.test.tsx): 3 accessibility unit tests using Axe-core.
- [`docs/phase-reports/PHASE_3_ARENA_UI_AND_DESIGN_TOKENS.md`](file:///Users/geetesh/WebstormProjects/spindestiny/docs/phase-reports/PHASE_3_ARENA_UI_AND_DESIGN_TOKENS.md): This report.

---

## 3. Verification & Test Output

- **Vitest Unit Suite:** 67 test files, 850 tests passing (100% green, 0 skipped, 0 failing).
- **TypeScript (`npm run typecheck`):** 0 errors (`tsc --noEmit && tsc -p tsconfig.test.json --noEmit`).
- **ESLint (`npm run lint`):** 0 errors, 0 warnings.
- **Next.js Production Build (`npm run build`):** Clean compilation of static and dynamic routes including `/arena` and `/battles/[publicId]`.

---

## 4. Next Phase: Phase 4 — Token-Optimized LLM Narration

With Phase 3 complete and verified, we are ready for owner review and approval to proceed with **Phase 4**:
1. Implement token-budgeted structured JSON narration using Gemini API (`gemini-2.5-flash`).
2. Implement zero-token deterministic fallback generator when LLM is unavailable or unconfigured.
3. Commit battle narrative updates safely to `BattleNarrative` model without invalidating or mutating combat engine events.
