# SpinDestiny

A free hero/villain character generator. Spin the wheels, discover your randomized character, and compete on the public leaderboards.

## Quick start (local development)

**Prerequisites:** Node.js 22+, Docker. Docker Compose (v2 `docker compose` or legacy v1.29 `docker-compose`) is optional.

```bash
# 1. Install dependencies
npm install

# 2. Environment: DATABASE_URL is pre-filled for the local Docker database
cp .env.example .env.local

# 3. Start the project's own Postgres container (spindestiny-db on 127.0.0.1:5434)
docker compose up -d        # Compose v2
# or: docker-compose up -d  # Compose v1.29
# or: npm run db:up         # no Compose needed (plain docker run)

# 4. Check Prisma can reach the database
npx prisma migrate status --config prisma/config.ts

# 5. Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Health check: `GET /api/health`.

The schema and first migration exist (Phase 2). To create the tables in your local database: `npx prisma migrate deploy --config prisma/config.ts`. Nothing in the app reads or writes them until Phase 3. There is no seed script yet (`npm run db:seed` arrives with admin accounts in Phase 6).

### Database notes

- The dev database uses throwaway credentials (`spindestiny` / `spindestiny_dev`) and listens on localhost only. Never reuse them anywhere else.
- Port 5434 is the default so it doesn't clash with a native Postgres (5432) or other containers. To change it, set `SPINDESTINY_DB_PORT` when starting the container and update `DATABASE_URL` in `.env.local` to match.
- Prisma CLI commands read `.env.local` and `.env` via `prisma/config.ts`. Variables already set in your shell or CI take precedence.
- To wipe local data: `docker compose down -v` (deletes the `spindestiny_pgdata` volume).

## Testing

```bash
npm run test:run                   # Unit tests (Vitest)
docker compose --profile test up -d redis-test   # once: test-only Redis on 127.0.0.1:6380
TEST_DATABASE_URL="postgresql://spindestiny:spindestiny_dev@localhost:5434/postgres" \
TEST_REDIS_URL="redis://localhost:6380" \
  npm run test:integration         # DB, API and rate-limit tests (creates/drops sd_test_* DBs)
npx playwright install chromium    # once per machine
npm run build                      # browser tests run against the production build
TEST_DATABASE_URL="postgresql://spindestiny:spindestiny_dev@localhost:5434/postgres" \
  npm run test:e2e                 # E2E, game flow, responsive and axe (creates/drops sd_test_e2e_*)
# Also in Firefox: npx playwright install firefox, then E2E_FIREFOX=1 npm run test:e2e
```

## API

The JSON API (sessions, reveals, leaderboards, characters) is documented in `docs/API.md`.
Production needs `APP_HMAC_SECRET` (see `.env.example`). Local development works without it.

Retention cleanup: `npm run db:cleanup` (see `docs/OPERATIONS_RUNBOOK.md`).

## Common commands

```bash
npm run dev          # Dev server with Turbopack
npm run build        # Production build
npm run start        # Production server
npm run lint         # ESLint
npm run lint:fix     # ESLint with auto-fix
npm run typecheck    # TypeScript check
npm run format       # Prettier (write)
npm run format:check # Prettier (check)
npm run test         # Vitest (watch)
npm run test:run     # Vitest (single run)
npm run test:e2e     # Playwright (run `npm run build` first)

npm run db:up        # Start local Postgres without Compose
npm run db:migrate   # Run pending migrations (dev)
npm run db:generate  # Regenerate Prisma client
npm run db:seed      # Seed admin account
npm run db:studio    # Open Prisma Studio
npm run db:reset     # Reset and re-migrate (dev only)
```

## Environment variables

See `.env.example` for a complete reference with descriptions.

## Architecture

See `docs/ARCHITECTURE.md`.

## Project documentation

| Document                             | Contents                               |
| ------------------------------------ | -------------------------------------- |
| `docs/ARCHITECTURE.md`               | Stack, key decisions, directory layout |
| `docs/DECISIONS.md`                  | Architecture decision log              |
| `docs/PRODUCT_SPEC.md`               | Product requirements and user journeys |
| `docs/DATA_MODEL.md`                 | Database schema overview               |
| `docs/SECURITY_THREAT_MODEL.md`      | Threats and mitigations                |
| `docs/PRIVACY_DATA_MAP.md`           | Data inventory and processors          |
| `docs/LEGAL_COMPLIANCE_CHECKLIST.md` | Legal items requiring review           |
| `docs/TEST_STRATEGY.md`              | Testing approach and coverage targets  |
| `docs/PHASE_GATES.md`                | Per-phase acceptance criteria          |
| `docs/IMPLEMENTATION_PLAN.md`        | Phase sequence and scope               |
| `docs/ASSET_LICENSES.md`             | Asset and font licensing               |
| `docs/DEPLOYMENT.md`                 | Deployment instructions                |
| `docs/OPERATIONS_RUNBOOK.md`         | Operational procedures                 |
| `docs/LAUNCH_CHECKLIST.md`           | Pre-launch verification checklist      |
| `docs/TEST_REPORT.md`                | Actual test results per phase          |
