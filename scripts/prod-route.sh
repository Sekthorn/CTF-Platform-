#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

case "${1:-}" in
    blue) api=backend; ui=frontend ;;
    green) api=backend-green; ui=frontend-green ;;
    *) echo "Usage: bash scripts/prod-route.sh blue|green" >&2; exit 2 ;;
esac
runtime=infrastructure/nginx/runtime
install -d -m 0755 "$runtime" "$runtime/assets"
tmp=$(mktemp "$runtime/.routes.XXXXXX")
trap 'rm -f -- "$tmp"' EXIT
chmod 0644 "$tmp"
cat > "$tmp" <<EOF
# $1
upstream backend_upstream {
    zone backend_$1 64k;
    server $api:3000 resolve;
    keepalive 16;
}
upstream frontend_upstream {
    zone frontend_$1 64k;
    server $ui:8080 resolve;
    keepalive 8;
}
EOF
mv -f -- "$tmp" "$runtime/routes.conf"
