# Phase Report: Battle Visuals and Clash Sound Effects

**Date:** 2026-10-20  
**Status:** Completed & Verified  
**Previous Baseline:** Phase 3 (Arena UI & Design Tokens) + Spin Linkage (852 tests)  
**Current Baseline:** 873 tests passing across 70 test suites, 0 TypeScript errors, 0 ESLint warnings, Next.js production build succeeds  

---

## 1. Executive Summary

This enhancement delivers client-side character-versus-character visual confrontation, active combat event emphasis, accessible battle audio with sound preferences, and a clean resolution to the Antihero snapshot alignment contract.

All audio and visual features are strictly presentation-layer and deterministic:
1. **Zero Pay-to-Win Invariant Preserved:** No gameplay rules, dice rolls, initiative orders, damage formulas, or leaderboard rankings were altered.
2. **Zero Third-Party Audio Dependencies:** All sound effects are 100% original to SpinDestiny, synthesized mathematically from oscillators and seeded PRNG noise, and hosted locally with zero external network requests or licensing fees.
3. **Antihero Identity Integrity:** Audited `src/lib/battles/snapshot.ts` and updated `FighterSnapshot` to preserve original character identity (`originalAlignment: "antihero"`, `antiheroPath`) alongside the combat-side assignment (`side: Side`, `alignment: "hero" | "villain"`).

---

## 2. Changed & Created Files

### A. Core Battle Engine & Antihero Snapshot Contracts
- [`src/lib/battles/domain.ts`](file:///Users/geetesh/WebstormProjects/spindestiny/src/lib/battles/domain.ts): Added `originalAlignment`, `antiheroPath`, and `portraitUrl` to `FighterSnapshot` type and `snapshotSchema`. Refined validation so hero/villain combat-side contracts hold while allowing genuine character identity to persist.
- [`src/lib/battles/snapshot.ts`](file:///Users/geetesh/WebstormProjects/spindestiny/src/lib/battles/snapshot.ts): Fixed `characterToFighterSnapshot` so Antiheroes preserve their genuine identity (`originalAlignment: "antihero"`, `antiheroPath`) instead of overwriting character metadata.

### B. Visual Presentation Components
- [`src/components/character/character-portrait.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/components/character/character-portrait.tsx) *(New)*: Displays genuine character portrait artwork if available; on missing image or `onError`, seamlessly falls back to the SpinDestiny Grimoire `CharacterCrest` with proper alignment palette.
- [`src/components/arena/versus-stage.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/components/arena/versus-stage.tsx): Updated to display the two selected champions facing each other in full grandeur with portraits, alignment badges, antihero paths, rarity tiers, and head-to-head stat bars.
- [`src/components/battle/duel-hud.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/components/battle/duel-hud.tsx): Updated with dynamic event-driven visual feedback:
  - Active attacker posture & ring glow (`data-combat-active="attacker"`)
  - Defender damage flash & pulse (`data-combat-active="hit"`)
  - Defender shield deflection glimmer (`data-combat-active="blocked"`)
  - Guard stance shimmer (`guard`)
  - Victor laurels and decider trophies
  - Antihero badge and crest rendering based on `originalAlignment`

### C. Battle Audio System
- [`src/lib/client/battle-audio.ts`](file:///Users/geetesh/WebstormProjects/spindestiny/src/lib/client/battle-audio.ts) *(New)*: Pure Web Audio API synthesizer for battle clash audio:
  - `playAttackImpact("hit" | "blocked" | "heavy")`: Fast-attack low-frequency pitch drop + transient noise crack
  - `playBlock()`: Resonant high-frequency metallic shield deflection ping
  - `playVictory()`: Resonant 4-voice ascending chime chord with orchestral sub
  - Safe gain limiter (master 0.35), user-gesture unlocking, and concurrency safety (`stopAll`)
- [`scripts/generate-battle-sfx.mjs`](file:///Users/geetesh/WebstormProjects/spindestiny/scripts/generate-battle-sfx.mjs) *(New)*: Script generating deterministic 16-bit mono WAV files into `public/sfx/`:
  - `public/sfx/battle-impact.wav` (0.35s)
  - `public/sfx/battle-block.wav` (0.28s)
  - `public/sfx/battle-victory.wav` (1.20s)
- [`src/components/battle/use-battle-sound.ts`](file:///Users/geetesh/WebstormProjects/spindestiny/src/components/battle/use-battle-sound.ts) *(New)*: React hook reading and persisting sound mute preferences via the existing `sd-sound` localStorage key.
- [`src/components/battle/replay-controls.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/components/battle/replay-controls.tsx): Added accessible sound mute toggle button (`Volume2` / `VolumeX`) with ARIA labels.
- [`src/components/battle/battle-replay-view.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/src/components/battle/battle-replay-view.tsx): Wired combat events to sound playback, firing sounds **only on forward step advancement**, preventing audio triggers during resets, backward seeks, pauses, or unrelated re-renders. Added keyboard shortcut `M` to toggle mute.

### D. Automated Test Suites
- [`tests/unit/components/character-portrait.test.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/tests/unit/components/character-portrait.test.tsx) *(New)*: 4 tests covering custom image rendering, missing image fallback, load error fallback, and antihero crest palette.
- [`tests/unit/client/battle-audio.test.ts`](file:///Users/geetesh/WebstormProjects/spindestiny/tests/unit/client/battle-audio.test.ts) *(New)*: 6 tests covering Web Audio node graphs, sound scheduling, muting, stopAll, and error suppression.
- [`tests/unit/components/battle-visuals-and-audio.test.tsx`](file:///Users/geetesh/WebstormProjects/spindestiny/tests/unit/components/battle-visuals-and-audio.test.tsx) *(New)*: 9 tests covering VersusStage showdown visuals, DuelHud active event emphasis, ReplayControls sound toggle, and BattleReplayView step-by-step sound triggering and keyboard shortcuts.
- [`tests/unit/battles/snapshot.test.ts`](file:///Users/geetesh/WebstormProjects/spindestiny/tests/unit/battles/snapshot.test.ts): Added regression tests verifying Antihero identity preservation on both Hero and Villain combat sides.

---

## 3. Asset Licenses and Sources

| Asset / File | Source | License | Description |
| :--- | :--- | :--- | :--- |
| `src/lib/client/battle-audio.ts` | Original procedural synthesis (DeepMind/SpinDestiny) | MIT (Repository License) | Procedurally generated Web Audio API oscillators, biquad filters, and noise buffers. No external audio files or samples used. |
| `public/sfx/battle-impact.wav` | Deterministic script (`scripts/generate-battle-sfx.mjs`) | MIT (Repository License) | 16-bit mono 44.1kHz PCM WAV generated from sine wave sweep (130Hz->45Hz) + seeded PRNG noise. |
| `public/sfx/battle-block.wav` | Deterministic script (`scripts/generate-battle-sfx.mjs`) | MIT (Repository License) | 16-bit mono 44.1kHz PCM WAV generated from high harmonic metallic resonance (680Hz + 1360Hz + 2040Hz) + noise burst. |
| `public/sfx/battle-victory.wav` | Deterministic script (`scripts/generate-battle-sfx.mjs`) | MIT (Repository License) | 16-bit mono 44.1kHz PCM WAV generated from additive chord tones (220Hz, 277.18Hz, 329.63Hz, 440Hz, 880Hz). |
| Grimoire Crests | Original SVG (`src/components/character/character-crest.tsx`) | MIT (Repository License) | Vector-based SVG shield and crossed blades for Hero (Argent), Villain (Ember), and Antihero (Bone). |

---

## 4. Test Verification & Exact Results

### Test Suite Summary
- **Total Test Files:** 70 passed (70 total)
- **Total Tests:** 873 passed (873 total)
- **TypeScript Check (`npm run typecheck`):** 0 errors (`tsc --noEmit && tsc -p tsconfig.test.json --noEmit`)
- **Lint Check (`npm run lint`):** 0 errors, 0 warnings (`eslint`)
- **Production Build (`npm run build`):** Successfully compiled and optimized 21 static and dynamic routes.

### Specific Test Suite Results
1. `tests/unit/components/character-portrait.test.tsx`: 4/4 passed (82ms)
2. `tests/unit/client/battle-audio.test.ts`: 6/6 passed (9ms)
3. `tests/unit/components/battle-visuals-and-audio.test.tsx`: 9/9 passed (204ms)
4. `tests/unit/battles/snapshot.test.ts`: 10/10 passed (11ms)
5. `tests/unit/battles/engine.test.ts`: 31/31 passed (21ms)
6. `tests/unit/a11y/arena-a11y.test.tsx`: 3/3 passed (axe WCAG AA verified)

---

## 5. Accessibility (a11y) & UX Considerations

1. **Reduced Motion:**
   - All attack leans, damage shakes, and scale transforms use Tailwind's `motion-safe:` modifier (e.g. `motion-safe:scale-[1.02]`, `motion-safe:animate-pulse`).
   - Users with `prefers-reduced-motion: reduce` receive static border and background ring highlights without motion or jarring flashes.
2. **Audio Autonomy & Disclosures:**
   - Audio is strictly optional and never required to understand battle outcomes.
   - Initial sound preference respects `sd-sound` in localStorage, already disclosed in the privacy/cookie policy.
   - Visible toggle button in `ReplayControls` with dynamic `aria-label` for screen readers.
   - Keyboard shortcut `M` allows quick mute/unmute without moving focus away from the timeline.
3. **WCAG Contrast & Semantic Landmarks:**
   - Text contrast meets WCAG AA on dark backgrounds (`text-ink`, `text-ink-muted`, `text-hero`, `text-villain`, `text-gold`).
   - Headings are logically nested (`h1` page title, `h2` main regions, semantic `<p>` within showdown cards to avoid redundant heading announcements).
   - High-contrast fallback shields for characters lacking custom portraits.

---

## 6. Limitations & Outstanding Manual Checks

1. **Browser Autoplay Policies:**
   - Web browsers (Chrome, Safari, Firefox) restrict audio playback until a user interaction gesture. The system safely handles suspended states via `sound.unlock()` triggered upon clicking Play, Step, or Mute toggle.
2. **Portrait Image Dimensions:**
   - When custom portrait images are provided, `object-cover` ensures they fill the aspect-square card without distortion, but arbitrarily tall or wide aspect ratios may be cropped to fit.
3. **Outstanding Manual Checks:**
   - Manual verification on Safari iOS and Android mobile to observe tactile haptic/sound feel during fast 2x replay.
