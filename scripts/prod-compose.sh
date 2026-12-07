#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
# Keep the edge trust policy tied to the deployment environment file.
unset WEBSEC_EDGE_MODE
compose_files=(-f docker-compose.prod.yml)
if [[ -r .env.production ]] && grep -qx 'WEBSEC_EDGE_MODE=private' .env.production; then
    compose_files+=(-f docker-compose.private.yml)
fi
exec docker compose --project-name websec-production --env-file .env.production "${compose_files[@]}" "$@"
