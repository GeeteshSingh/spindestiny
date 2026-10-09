# SpinDestiny — Test Strategy

> Status: Phase 0 stub.

## Layers

### Unit tests (Vitest)

Location: `tests/unit/`
Scope: Pure domain logic with no I/O dependencies.

Key areas:

- Character generation engine (attribute ranges, scoring, rarity)
- Configuration versioning
- Session token generation and validation
- Consent state transitions
- Input validation schemas (Zod)
- Leaderboard sorting and tie-breaking

Run: `npm run test:run`

### Integration tests (Vitest + real DB)

Location: `tests/integration/`
Scope: Service layer against a test PostgreSQL instance.

Key areas:

- Character persistence
- Session idempotency (concurrent duplicate requests → single character)
- Leaderboard queries and pagination
- Admin auth and authorization
- Consent record persistence
- Moderation actions

Run: `npm run test:run` (requires `TEST_DATABASE_URL`)

### End-to-end tests (Playwright)

Location: `tests/e2e/`
Scope: Full browser automation against a running dev server.

Required scenarios:

1. New visitor opens landing page
2. User completes full character generation
3. Character is revealed and shareable
4. User views all three leaderboard views
5. User declines non-essential cookies
6. User changes consent preferences
7. User opens donation action (when configured)
8. User uses site on mobile viewport (375px)
9. User navigates by keyboard only
10. Admin logs in and moderates a character
11. Generation retry after simulated network failure

Run: `npx playwright test`

## Test data

- Unit tests: pure functions, no fixtures needed
- Integration tests: seeded test DB, cleaned between runs
- E2E tests: dev server with seeded DB

## Coverage targets

- Unit: 90%+ for generation engine, scoring, rarity
- Integration: all critical paths (idempotency, auth, leaderboard)
- E2E: all 11 scenarios above pass before launch

## CI enforcement

All unit + integration tests must pass on every PR. E2E tests run on main branch before deployment.
