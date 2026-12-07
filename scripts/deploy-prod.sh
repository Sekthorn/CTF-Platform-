#!/usr/bin/env bash
# Deploy a CI-verified application update, or a release with reviewed migrations.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
compose() { bash scripts/prod-compose.sh "$@"; }

mode=${1:-}
case "$mode:${2:-}" in
    --auto:|--compatible-migrations:|--compatible-migrations:--local-backup) ;;
    *) echo 'Usage: deploy-prod.sh --auto | --compatible-migrations [--local-backup]' >&2; exit 2 ;;
esac
exec 9> infrastructure/nginx/runtime/deploy.lock
flock -n 9
[[ -z "$(git status --porcelain)" ]] || { echo "Commit or review working-tree changes first." >&2; exit 1; }
deploy_branch=$(git symbolic-ref --short HEAD)
case "$deploy_branch" in
    production|main) ;;
    *) echo "Deploy from production or main." >&2; exit 1 ;;
esac

select_automatic_revision() {
    local remote repository live_release live_revision runs
    if [[ "$deploy_branch" != production ]]; then
        echo 'Automatic deployments require the production branch.' >&2
        exit 1
    fi
    remote=$(git remote get-url origin)
    if [[ ! "$remote" =~ ^https://github\.com/([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)$ ]]; then
        echo 'Automatic CI checks require a public GitHub HTTPS origin.' >&2
        exit 1
    fi
    repository=${BASH_REMATCH[1]%.git}

    git fetch --no-tags origin production
    candidate=$(git rev-parse --verify 'FETCH_HEAD^{commit}')
    live_release=$(compose exec -T nginx wget -qO- http://127.0.0.1:8081/ready |
        jq -er '.data.release | select(test("^[a-f0-9]{7,40}$"))')
    live_revision=$(git rev-parse --verify "$live_release^{commit}")
    if [[ "$candidate" == "$live_revision" ]]; then
        echo "Production is already serving $live_release."
        exit 0
    fi
    if ! git merge-base --is-ancestor HEAD "$candidate" || ! git merge-base --is-ancestor "$live_revision" "$candidate"; then
        echo 'Production does not fast-forward from the checkout and the live release. Review it manually.' >&2
        exit 1
    fi

    runs=$(curl -fsS --max-time 12 -H 'Accept: application/vnd.github+json' \
        "https://api.github.com/repos/$repository/actions/workflows/ci.yml/runs?branch=production&event=push&head_sha=$candidate&per_page=1")
    if ! jq -e --arg sha "$candidate" 'any(.workflow_runs[];
        .head_sha == $sha and .head_branch == "production" and .event == "push"
        and .status == "completed" and .conclusion == "success")' <<< "$runs" >/dev/null; then
        echo "Waiting for successful production CI on $candidate."
        exit 0
    fi
    if ! git diff --quiet "$live_revision" "$candidate" -- \
        backend/prisma docker-compose.prod.yml docker-compose.private.yml infrastructure/nginx; then
        echo "Release $candidate changes Prisma files or the running infrastructure. Review it for manual deployment."
        exit 0
    fi
}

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
if [[ "$mode" == --auto ]]; then
    select_automatic_revision
    git merge --ff-only "$candidate"
else
    compose exec -T nginx wget -qO- http://127.0.0.1:8081/ready >/dev/null
    git pull --ff-only origin "$deploy_branch"
fi
export WEBSEC_RELEASE="$(git rev-parse --short=12 HEAD)"
compose config --quiet
build_services=("$api" "$ui")
if [[ "$mode" == --compatible-migrations ]]; then build_services+=(migrate); fi
compose build --pull "${build_services[@]}"
if [[ "${2:-}" == --local-backup || ( "$mode" == --auto && ! -r /etc/websec/backup.env ) ]]; then
    bash scripts/backup-prod.sh --local
else
    bash scripts/backup-prod.sh
fi
if [[ "$mode" == --compatible-migrations ]]; then
    compose run --rm --no-deps migrate
fi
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
