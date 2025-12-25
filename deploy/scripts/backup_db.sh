#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
FILE="backup_${TIMESTAMP}.sql"
echo "[backup] Writing ${FILE}"
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod exec -T postgres pg_dump -U ${POSTGRES_USER:-iship} ${POSTGRES_DB:-iship} > "${FILE}"
echo "[backup] Saved to ${FILE}"
