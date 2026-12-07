#!/usr/bin/env bash
set -euo pipefail

fail() { printf '%s\n' "$*" >&2; exit 1; }

(( EUID != 0 )) || fail 'Run this as the Ubuntu deployment user with sudo access.'
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)
[[ "$root" =~ ^/[A-Za-z0-9_./-]+$ ]] || fail 'Use a checkout path without spaces or special characters.'
cd "$root"
[[ -d .git && "$(git branch --show-current)" == production ]] || fail 'Run this from your production clone.'
[[ -z "$(git status --porcelain)" ]] || fail 'Review and save local checkout changes before enabling automatic deployment.'
[[ -r .env.production && -f infrastructure/nginx/runtime/routes.conf ]] || fail 'Complete the initial VM deployment first.'
getent group docker >/dev/null || fail 'Install Docker Engine first.'

sudo -v
if ! command -v age >/dev/null || ! command -v age-keygen >/dev/null; then
    sudo apt-get update
    sudo apt-get install -y age
fi

operator=$(id -un)
[[ "$operator" =~ ^[a-zA-Z0-9_-]+$ ]] || fail 'Use a standard Linux deployment username.'
temp=$(mktemp -d)
trap 'rm -f -- "$temp/websec-auto-deploy.service" "$temp/websec-auto-deploy.timer"; rmdir -- "$temp"' EXIT

cat > "$temp/websec-auto-deploy.service" <<EOF
[Unit]
Description=Deploy CI-approved WebSec production code
Wants=network-online.target
Requires=docker.service
After=network-online.target docker.service

[Service]
Type=oneshot
User=$operator
SupplementaryGroups=docker
WorkingDirectory=$root
Environment=GIT_TERMINAL_PROMPT=0
Environment=DOCKER_HOST=unix:///var/run/docker.sock
ExecStart=/bin/bash $root/scripts/deploy-prod.sh --auto
PrivateTmp=true
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=$root
TimeoutStartSec=30min
EOF

cat > "$temp/websec-auto-deploy.timer" <<'EOF'
[Unit]
Description=Check for WebSec production updates

[Timer]
OnBootSec=2min
OnUnitInactiveSec=5min

[Install]
WantedBy=timers.target
EOF

sudo systemd-analyze verify "$temp/websec-auto-deploy.service" "$temp/websec-auto-deploy.timer"
sudo install -m 0644 "$temp/websec-auto-deploy.service" "$temp/websec-auto-deploy.timer" /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now websec-auto-deploy.timer
sudo systemctl list-timers websec-auto-deploy.timer --no-pager
