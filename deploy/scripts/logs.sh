#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

SERVICE="${1:-api}"
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod logs -f "$SERVICE"
