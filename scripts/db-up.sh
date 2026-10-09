#!/usr/bin/env bash
# Starts the local development Postgres without Docker Compose.
# Equivalent to `docker compose up -d db`; uses the same container and volume
# names, so the two methods are interchangeable. Only touches resources named
# spindestiny-db / spindestiny_pgdata.
set -euo pipefail

PORT="${SPINDESTINY_DB_PORT:-5434}"
NAME="spindestiny-db"
VOLUME="spindestiny_pgdata"

if docker container inspect "$NAME" >/dev/null 2>&1; then
  if [ "$(docker container inspect -f '{{.State.Running}}' "$NAME")" != "true" ]; then
    docker start "$NAME" >/dev/null
  fi
  echo "Container $NAME is running."
else
  docker volume create "$VOLUME" >/dev/null
  docker run -d \
    --name "$NAME" \
    -p "127.0.0.1:${PORT}:5432" \
    -e POSTGRES_USER=spindestiny \
    -e POSTGRES_PASSWORD=spindestiny_dev \
    -e POSTGRES_DB=spindestiny \
    -v "${VOLUME}:/var/lib/postgresql/data" \
    postgres:16-alpine >/dev/null
  echo "Created $NAME on 127.0.0.1:${PORT}."
fi

printf "Waiting for Postgres"
for _ in $(seq 1 30); do
  if docker exec "$NAME" pg_isready -U spindestiny -d spindestiny >/dev/null 2>&1; then
    echo " ready."
    exit 0
  fi
  printf "."
  sleep 1
done
echo " timed out." >&2
exit 1
