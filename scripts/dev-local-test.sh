#!/usr/bin/env bash
# Run the dev server against the disposable local test database `spindestiny_local_test`
# (Docker, see docker-compose.yml), without touching .env.local or the original
# `spindestiny` database. Refuses to start unless that database is fully migrated.
set -euo pipefail
port="${SPINDESTINY_DB_PORT:-5434}"
export DATABASE_URL="postgresql://spindestiny:spindestiny_dev@127.0.0.1:${port}/spindestiny_local_test"
if ! npx --no-install prisma migrate status --config prisma/config.ts >/dev/null 2>&1; then
  echo "spindestiny_local_test is missing migrations (or unreachable). Apply them with:" >&2
  echo "  DATABASE_URL=\"postgresql://spindestiny:<local password>@127.0.0.1:${port}/spindestiny_local_test\" npm run db:migrate:prod" >&2
  exit 1
fi
exec npx --no-install next dev --turbopack -p "${PORT:-3000}"
