#!/usr/bin/env bash
# Deploy an application release after reviewing backward-compatible migrations.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
compose() { bash scripts/prod-compose.sh "$@"; }

[[ "${1:-}" == --compatible-migrations ]] || {
    echo "Review migrations first, then pass --compatible-migrations." >&2; exit 2;
}
exec 9> infrastructure/nginx/runtime/deploy.lock
flock -n 9
[[ -z "$(git status --porcelain)" ]] || { echo "Commit or review working-tree changes first." >&2; exit 1; }
deploy_branch=$(git symbolic-ref --short HEAD)
case "$deploy_branch" in
    production|main) ;;
    *) echo "Deploy from production or main." >&2; exit 1 ;;
esac

origin=$(sed -n 's/^CTF_DOMAIN=//p' .env.production)
[[ "$origin" =~ ^[a-zA-Z0-9.-]+$ ]] || { echo "Set CTF_DOMAIN in .env.production." >&2; exit 1; }
edge_mode=$(sed -n 's/^WEBSEC_EDGE_MODE=//p' .env.production)
edge_route=()
case "${edge_mode:-cloudflare}" in
    cloudflare) ;;
    direct|private) edge_route=(--noproxy "$origin" --resolve "$origin:443:127.0.0.1") ;;
    *) echo "Set WEBSEC_EDGE_MODE to cloudflare, direct, or private." >&2; exit 1 ;;
esac
if [[ "$edge_mode" == private && -f infrastructure/certbot/local/ca.crt ]]; then
    edge_route+=(--cacert infrastructure/certbot/local/ca.crt)
fi
previous=$(head -n 1 infrastructure/nginx/runtime/routes.conf)
case "$previous" in
    '# blue') old=blue; next=green; api=backend-green; ui=frontend-green ;;
    '# green') old=green; next=blue; api=backend; ui=frontend ;;
    *) echo "Initialize the edge route before deploying." >&2; exit 1 ;;
esac

compose config --quiet
compose exec -T nginx wget -qO- http://127.0.0.1:8081/ready >/dev/null
git pull --ff-only origin "$deploy_branch"
export WEBSEC_RELEASE="$(git rev-parse --short=12 HEAD)"
compose config --quiet
compose build --pull "$api" "$ui" migrate
bash scripts/backup-prod.sh
compose run --rm --no-deps migrate
compose up -d --no-deps --no-build --wait --wait-timeout 150 "$api" "$ui"
ready_release() {
    jq -e --arg release "$WEBSEC_RELEASE" '.data.status == "ok" and .data.release == $release' >/dev/null
}
compose exec -T nginx wget -qO- "http://$api:3000/api/v1/health" | ready_release
compose exec -T nginx wget -qO- "http://$ui:8080/health" >/dev/null
compose cp "$ui:/usr/share/nginx/html/assets/." infrastructure/nginx/runtime/assets/

rollback() {
    bash scripts/prod-route.sh "$old"
    compose exec -T nginx nginx -t && compose exec -T nginx nginx -s reload
}
bash scripts/prod-route.sh "$next"
check_cutover() {
    for attempt in {1..8}; do
        if curl "${edge_route[@]}" -fsS --max-time 5 "https://$origin/api/v1/health" | ready_release; then
            return 0
        fi
        sleep 2
    done
    return 1
}
if ! compose exec -T nginx nginx -t ||
   ! compose exec -T nginx nginx -s reload ||
   ! check_cutover ||
   ! curl "${edge_route[@]}" -fsS --retry 3 --max-time 10 "https://$origin/" >/dev/null; then
    rollback
    echo "Application traffic returned to $old. Review release logs and migration state." >&2
    exit 1
fi
echo "Release $WEBSEC_RELEASE is active on $next. Retained $old for application rollback."
