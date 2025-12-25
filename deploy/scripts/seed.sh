#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

echo "[seed] Seeding database..."
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod run --rm api pnpm --filter api prisma db seed
echo "[seed] Done."
