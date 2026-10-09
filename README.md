# SpinDestiny

A free hero/villain character generator. Spin the wheels, discover your randomized character, and compete on the public leaderboards.

## Quick start (local development)

**Prerequisites:** Node.js 22+, Docker

```bash
# Install dependencies
npm install

# Start local PostgreSQL
docker compose up -d

# Copy and fill in environment variables
cp .env.example .env.local
# Edit .env.local — DATABASE_URL is pre-filled for the Docker default

# Run database migrations
npm run db:migrate

# Seed the admin account (set ADMIN_EMAIL + ADMIN_PASSWORD in .env.local first)
npm run db:seed

# Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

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

| Document | Contents |
|---|---|
| `docs/ARCHITECTURE.md` | Stack, key decisions, directory layout |
| `docs/DECISIONS.md` | Architecture decision log |
| `docs/PRODUCT_SPEC.md` | Product requirements and user journeys |
| `docs/DATA_MODEL.md` | Database schema overview |
| `docs/SECURITY_THREAT_MODEL.md` | Threats and mitigations |
| `docs/PRIVACY_DATA_MAP.md` | Data inventory and processors |
| `docs/LEGAL_COMPLIANCE_CHECKLIST.md` | Legal items requiring review |
| `docs/TEST_STRATEGY.md` | Testing approach and coverage targets |
| `docs/PHASE_GATES.md` | Per-phase acceptance criteria |
| `docs/IMPLEMENTATION_PLAN.md` | Phase sequence and scope |
| `docs/ASSET_LICENSES.md` | Asset and font licensing |
| `docs/DEPLOYMENT.md` | Deployment instructions |
| `docs/OPERATIONS_RUNBOOK.md` | Operational procedures |
| `docs/LAUNCH_CHECKLIST.md` | Pre-launch verification checklist |
| `docs/TEST_REPORT.md` | Actual test results per phase |
