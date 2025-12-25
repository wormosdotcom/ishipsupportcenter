#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

echo "[migrate] Running prisma migrate deploy..."
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod run --rm api pnpm --filter api prisma migrate deploy
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod run --rm api pnpm --filter api prisma generate
echo "[migrate] Done."
