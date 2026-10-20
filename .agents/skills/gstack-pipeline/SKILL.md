---
name: gstack-pipeline
description: Executes Garry Tan's startup team sprint lifecycle (CEO Review, Eng Review, Design Review, QA, Ship) for feature phases.
---

# gstack Sprint Pipeline

Execute structured role-based reviews before merging code changes.

## Commands & Workflows

- **CEO Review (`/plan-ceo-review`):** Validate scope against core product value. Is this MVP lean? Does it preserve free-to-play rules?
- **Eng Review (`/plan-eng-review`):** Inspect DB schema migrations (additive only), idempotency keys, deterministic engine isolation, and test coverage.
- **Design Review (`/plan-design-review`):** Audit against Tailwind `@theme` design tokens. Eliminate generic AI templates, gradients, and cards. Verify WCAG AA contrast.
- **QA (`/qa`):** Run Vitest targeted unit tests and Playwright browser verification in headless mode.
- **Ship (`/ship`):** Verify clean `git status`, passing typecheck, lint, and build checks before staging PRs.
