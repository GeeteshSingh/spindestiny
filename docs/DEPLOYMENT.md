# SpinDestiny — Deployment Guide

> Status: Phase 0 stub. Completed in Phase 11.

## Default target: Vercel + Neon (PostgreSQL)

### Prerequisites

- Vercel account
- Neon (or Supabase) managed PostgreSQL project
- Node.js 22 locally

### Local development

```bash
# 1. Clone and install
git clone <repo>
cd spinDestiny
npm install

# 2. Start local Postgres
docker compose up -d

# 3. Create .env.local (copy from .env.example and fill in values)
cp .env.example .env.local
# Set DATABASE_URL=postgresql://spindestiny:spindestiny_dev@localhost:5432/spindestiny

# 4. Run migrations and seed
npm run db:migrate
npm run db:seed

# 5. Start dev server
npm run dev
```

### Production deployment (Vercel)

Detailed steps to be documented in Phase 11.

### Environment variables

See `.env.example` for the full variable inventory.

### Database migrations

```bash
# Development
npm run db:migrate

# Production (CI/CD or manual)
npm run db:migrate:prod
```

### Rollback

Prisma supports rolling back migrations. Document specific rollback procedures in Phase 11.
