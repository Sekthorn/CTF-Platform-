#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
# Keep the edge trust policy tied to the deployment environment file.
unset WEBSEC_EDGE_MODE
exec docker compose --project-name websec-production --env-file .env.production -f docker-compose.prod.yml "$@"
