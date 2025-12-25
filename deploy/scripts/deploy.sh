#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

echo "[deploy] Building and starting containers..."
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod up -d --build
echo "[deploy] Done."
