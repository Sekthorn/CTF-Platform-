#!/usr/bin/env bash
set -euo pipefail
umask 077

usage() {
    cat <<'EOF'
Usage:
  bash scripts/bootstrap-prod.sh --domain ctf.example.com --tls certbot --email you@example.com [options]
  bash scripts/bootstrap-prod.sh --domain ctf.example.com --tls origin --cert /path/fullchain.pem --key /path/privkey.pem [options]
  bash scripts/bootstrap-prod.sh --edge-mode private --tls dns --domain ctf.example.com --email you@example.com --install-deps
  bash scripts/bootstrap-prod.sh --edge-mode private --tls local --domain websec.com --install-deps

Options:
  --edge-mode MODE          Select cloudflare (default), direct, or private
  --install-deps            Install missing Docker and Ubuntu tools
  --public-interface NAME  Override the interface selected by the IPv4 default route
  --enable-backups         Run a backup and schedule the nightly timer using /etc/websec/backup.env
  --help                   Show this help

Run as the deployment user on Ubuntu 24.04 with sudo access.
Private mode supports a local certificate authority or public DNS validation. Use SSH for browsing.
For public modes, set up public DNS and the provider or router firewall first.
Use scripts/deploy-prod.sh for releases after bootstrap.
EOF
}

fail() { printf 'Bootstrap: %s\n' "$*" >&2; exit 1; }

domain= tls= email= cert= key= public_if= edge_mode=cloudflare
install_deps=false
enable_backups=false
while (( $# )); do
    case "$1" in
        --domain|--tls|--email|--cert|--key|--public-interface|--edge-mode)
            (( $# >= 2 )) && [[ -n "$2" && "$2" != --* ]] || fail "Missing value for $1."
            case "$1" in
                --domain) domain=$2 ;;
                --tls) tls=$2 ;;
                --email) email=$2 ;;
                --cert) cert=$2 ;;
                --key) key=$2 ;;
                --public-interface) public_if=$2 ;;
                --edge-mode) edge_mode=$2 ;;
            esac
            shift 2 ;;
        --install-deps) install_deps=true; shift ;;
        --enable-backups) enable_backups=true; shift ;;
        --help|-h) usage; exit 0 ;;
        *) fail "Unknown option $1. See --help." ;;
    esac
done

label='[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?'
[[ "$domain" =~ ^$label(\.$label)+$ && "${#domain}" -le 253 && ! "$domain" =~ ^[0-9.]+$ ]] ||
    fail 'Pass a lowercase hostname such as ctf.example.com.'
case "$edge_mode" in
    cloudflare) [[ "$tls" != dns && "$tls" != local ]] || fail 'Use DNS or local TLS with --edge-mode private.' ;;
    direct) [[ "$tls" == certbot ]] || fail 'Direct mode requires --tls certbot for a browser-trusted certificate.' ;;
    private) [[ "$tls" == dns || "$tls" == local ]] || fail 'Private mode requires --tls dns or --tls local.' ;;
    *) fail 'Select --edge-mode cloudflare, direct, or private.' ;;
esac
case "$tls" in
    certbot|dns)
        [[ "$email" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ && -z "$cert$key" ]] ||
            fail 'Certbot requires --email. Pass certificate files only with --tls origin.' ;;
    origin)
        [[ -n "$cert" && -n "$key" && -z "$email" ]] ||
            fail 'Origin TLS requires --cert and --key.'
        [[ "$cert" == /* ]] || cert="$PWD/$cert"
        [[ "$key" == /* ]] || key="$PWD/$key" ;;
    local)
        [[ -z "$email$cert$key" ]] || fail 'Local TLS generates its own certificate. Omit email and certificate files.' ;;
    *) fail 'Select --tls certbot, origin, dns, or local.' ;;
esac

[[ -r /etc/os-release ]] || fail 'Run this script on Ubuntu 24.04.'
# shellcheck source=/etc/os-release
source /etc/os-release
[[ "$ID" == ubuntu && "$VERSION_ID" == 24.04 ]] || fail 'Run this script on Ubuntu 24.04.'
(( EUID != 0 )) || fail 'Run as the deployment user with sudo access.'
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)
[[ "$root" =~ ^/[A-Za-z0-9_./-]+$ ]] || fail 'Use a checkout path without spaces or special characters.'
cd "$root"
sudo -v

install_dependencies() {
    local packages=(ca-certificates curl git iproute2 iptables jq openssl)
    [[ "$edge_mode" != cloudflare ]] || packages+=(ipset)
    if [[ "$tls" == certbot || "$tls" == dns ]]; then packages+=(certbot); fi
    [[ "$enable_backups" != true ]] || packages+=(age awscli)
    sudo apt-get update
    sudo apt-get install -y "${packages[@]}"

    if ! docker compose version >/dev/null 2>&1 || ! docker buildx version >/dev/null 2>&1; then
        sudo install -d -m 0755 /etc/apt/keyrings
        if ! sudo test -e /etc/apt/keyrings/docker.asc; then
            sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
            sudo chmod 0644 /etc/apt/keyrings/docker.asc
        fi
        if ! sudo test -e /etc/apt/sources.list.d/docker.sources &&
           ! sudo test -e /etc/apt/sources.list.d/docker.list; then
            sudo tee /etc/apt/sources.list.d/docker.sources >/dev/null <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: noble
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF
        fi
        sudo apt-get update
        sudo apt-get install -y --no-remove docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
    fi
    sudo systemctl enable --now docker.service
}

if [[ "$install_deps" == true ]]; then install_dependencies; fi
for tool in docker ip flock curl jq openssl git; do
    command -v "$tool" >/dev/null || fail "Missing $tool. Rerun with --install-deps."
done
if [[ "$edge_mode" == cloudflare ]]; then
    command -v ipset >/dev/null || fail 'Install ipset or use --install-deps.'
fi
if [[ "$tls" == certbot || "$tls" == dns ]]; then
    command -v certbot >/dev/null || fail 'Install Certbot or use --install-deps.'
fi
if [[ "$enable_backups" == true ]]; then
    [[ -r /etc/websec/backup.env ]] || fail 'Create /etc/websec/backup.env before enabling backups.'
    for tool in aws age; do
        command -v "$tool" >/dev/null || fail "Missing $tool. Rerun with --install-deps."
    done
fi
docker compose version >/dev/null || fail 'Install the Docker Compose plugin or use --install-deps.'

unset DOCKER_CONTEXT COMPOSE_PROFILES COMPOSE_PROJECT_NAME
export DOCKER_HOST=unix:///var/run/docker.sock
sudo_docker=(sudo --preserve-env=DOCKER_HOST,WEBSEC_RELEASE docker)
docker_command=(docker)
compose_command=(bash "$root/scripts/prod-compose.sh")
if ! docker info >/dev/null 2>&1; then
    "${sudo_docker[@]}" info >/dev/null || fail 'Start the local Docker daemon.'
    docker_command=("${sudo_docker[@]}")
    compose_command=(sudo --preserve-env=DOCKER_HOST,WEBSEC_RELEASE "${compose_command[@]}")
fi
if [[ "$edge_mode" == private ]]; then
    docker_version=$("${docker_command[@]}" version --format '{{.Server.Version}}')
    [[ "$docker_version" =~ ^[0-9]+\. ]] && (( ${docker_version%%.*} >= 28 )) ||
        fail 'Private mode requires Docker Engine 28 or later for loopback port isolation.'
fi
compose() {
    "${compose_command[@]}" "$@"
}

runtime=infrastructure/nginx/runtime
webroot="$root/infrastructure/certbot/www"
local_tls_dir="$root/infrastructure/certbot/local"
local_ca="$local_tls_dir/ca.crt"
state="$runtime/bootstrap.state"
if [[ "$edge_mode" == private && ! -e .git ]]; then
    export WEBSEC_RELEASE=local
else
    WEBSEC_RELEASE=$(git rev-parse --short=12 HEAD)
    export WEBSEC_RELEASE
fi
install -d -m 0755 "$runtime" "$runtime/assets"
exec 9>"$runtime/deploy.lock"
flock -n 9 || fail 'Another deployment is running.'
scratch=$(mktemp -d)
acme_id=
probe=
env_tmp=
cleanup() {
    local result=$?
    if [[ -n "$acme_id" ]]; then
        "${docker_command[@]}" stop "$acme_id" >/dev/null 2>&1 || true
    fi
    [[ -z "$probe" ]] || rm -f -- "$probe"
    [[ -z "$env_tmp" ]] || rm -f -- "$env_tmp"
    rm -f -- "$scratch/"*
    rmdir -- "$scratch"
    if (( result != 0 )); then
        printf '%s\n' 'Bootstrap stopped. Correct the error and rerun the same command to resume.' >&2
    fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

write_bootstrap_state() {
    printf '%s %s %s %s\n' "$domain" "$WEBSEC_RELEASE" "$1" "$edge_mode" >"$state.next"
    mv -f -- "$state.next" "$state"
}

secret_names=(JWT_SECRET JWT_REFRESH_SECRET SETUP_SECRET DB_PASSWORD DB_ROOT_PASSWORD REDIS_PASSWORD)
# Compose environment variables take precedence over the deployment file.
unset "${secret_names[@]}" CTF_DOMAIN DB_NAME DB_USER JWT_EXPIRES_IN JWT_REFRESH_EXPIRES_IN WEBSEC_EDGE_MODE

prepare_environment() {
    local name value configured_edge_mode
    [[ ! -L .env.production ]] || fail '.env.production must not be a symbolic link.'
    if [[ ! -e .env.production ]]; then
        env_tmp=$(mktemp "$root/.env.production.XXXXXX")
        {
            printf 'CTF_DOMAIN=%s\n' "$domain"
            printf 'WEBSEC_EDGE_MODE=%s\n' "$edge_mode"
            for name in "${secret_names[@]}"; do
                value=$(openssl rand -hex 32) || return 1
                printf '%s=%s\n' "$name" "$value"
            done
            printf '%s\n' 'DB_NAME=websec_ctf' 'DB_USER=websec_app' \
                'JWT_EXPIRES_IN=8h' 'JWT_REFRESH_EXPIRES_IN=7d'
        } >"$env_tmp"
        mv -- "$env_tmp" .env.production
        env_tmp=
        printf '%s\n' 'Created .env.production with private deployment secrets.'
    fi
    [[ -f .env.production && ! -L .env.production && -O .env.production ]] ||
        fail '.env.production must be a regular file owned by the deployment user.'
    chmod 0600 .env.production
    [[ "$(sed -n 's/^CTF_DOMAIN=//p' .env.production)" == "$domain" ]] ||
        fail 'CTF_DOMAIN in .env.production must match --domain.'
    configured_edge_mode=$(sed -n 's/^WEBSEC_EDGE_MODE=//p' .env.production)
    [[ "${configured_edge_mode:-cloudflare}" == "$edge_mode" ]] ||
        fail 'WEBSEC_EDGE_MODE in .env.production must match --edge-mode.'
    local seen=()
    for name in "${secret_names[@]}"; do
        value=$(sed -n "s/^$name=//p" .env.production)
        [[ "$value" =~ ^[[:xdigit:]]{64,}$ ]] || fail "$name must be a hex secret of at least 64 characters."
        local prior
        for prior in "${seen[@]}"; do [[ "$value" != "$prior" ]] || fail "Use a distinct secret for $name."; done
        seen+=("$value")
    done
    if [[ "$edge_mode" == private ]]; then
        compose --profile green --profile ops config --format json | jq -e '
            ([.services[] | .ports[]?] | length) == 1
            and (.services.nginx.ports[0] |
                .host_ip == "127.0.0.1" and (.published | tostring) == "443"
                and .target == 8443 and .protocol == "tcp")' >/dev/null ||
            fail 'Private mode requires loopback-only HTTPS and Compose 2.24.4 or later.'
    else
        compose config --quiet
    fi
}

install_host_file() {
    local destination=$1 mode=$2 tmp="$scratch/host-file"
    cat >"$tmp"
    if sudo test -e "$destination"; then
        sudo cmp -s "$tmp" "$destination" || fail "Review the existing $destination before continuing."
    else
        sudo install -m "$mode" -o root -g root "$tmp" "$destination"
    fi
}

configure_origin_firewall() {
    local firewall_script=cloudflare-origin-firewall.sh
    local firewall_description='Cloudflare origin policy for WebSec published Docker ports'
    if [[ "$edge_mode" == direct ]]; then
        firewall_script=direct-vm-firewall.sh
        firewall_description='Direct ingress policy for WebSec published Docker ports'
    fi
    if [[ -z "$public_if" ]]; then
        public_if=$(ip -4 route get 1.1.1.1 | awk '{for (i=1; i<NF; i++) if ($i=="dev") {print $(i+1); exit}}')
    fi
    [[ "$public_if" =~ ^[A-Za-z0-9_.:-]+$ ]] || fail 'Pass the VPS public interface with --public-interface.'
    install_host_file /etc/systemd/system/websec-origin-firewall.service 0644 <<EOF
[Unit]
Description=$firewall_description
Requires=docker.service
Wants=network-online.target
After=docker.service network-online.target
PartOf=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/bin/bash $root/scripts/$firewall_script $public_if

[Install]
WantedBy=docker.service
EOF
    sudo systemctl daemon-reload
    sudo systemctl enable websec-origin-firewall.service
    sudo systemctl restart websec-origin-firewall.service
}

install_cert() {
    local certificate=$1 private_key=$2
    sudo env LC_ALL=C openssl x509 -in "$certificate" -noout -checkhost "$domain" |
        grep -Fq 'does match certificate' || fail 'The origin certificate does not match the hostname.'
    sudo env DOCKER_HOST="$DOCKER_HOST" bash "$root/scripts/install-origin-cert.sh" "$certificate" "$private_key"
}

issue_certbot_certificate() {
    local lineage="/etc/letsencrypt/live/$domain"
    if ! sudo openssl x509 -in "$lineage/fullchain.pem" -noout -checkend 2592000 >/dev/null 2>&1; then
        if [[ -z "$(compose ps -q --status running nginx)" ]]; then
            acme_id=$("${docker_command[@]}" run -d --rm --name "websec-acme-$$" \
                --publish 0.0.0.0:80:8080 --user 101:101 --read-only \
                --cap-drop ALL --security-opt no-new-privileges:true --memory 96m --pids-limit 32 \
                --tmpfs /tmp:rw,noexec,nosuid,nodev,size=16m,mode=1777 \
                --mount "type=bind,source=$root/infrastructure/nginx/acme-bootstrap.conf,target=/etc/nginx/acme.conf,readonly" \
                --mount "type=bind,source=$webroot,target=/var/www/certbot,readonly" \
                --entrypoint nginx nginx:stable-alpine -c /etc/nginx/acme.conf -g 'daemon off;')
        fi
        local nonce seen
        local -a probe_route=()
        if [[ "$edge_mode" == direct ]]; then
            probe_route=(--noproxy "$domain" --resolve "$domain:80:127.0.0.1")
        fi
        nonce=$(openssl rand -hex 16)
        probe="$webroot/.well-known/acme-challenge/bootstrap-$nonce"
        printf '%s' "$nonce" >"$probe"
        chmod 0644 "$probe"
        seen=$(curl "${probe_route[@]}" -fsS --max-time 10 --retry 3 --retry-all-errors "http://$domain/.well-known/acme-challenge/${probe##*/}") ||
            fail 'Could not reach the HTTP validation webroot. Check DNS, firewall rules, and port 80.'
        [[ "$seen" == "$nonce" ]] || fail 'The HTTP validation path returned different content.'
        rm -f -- "$probe"
        probe=
        sudo certbot certonly --webroot -w "$webroot" -d "$domain" --cert-name "$domain" \
            --keep-until-expiring --agree-tos --email "$email" --non-interactive
        if [[ -n "$acme_id" ]]; then
            "${docker_command[@]}" stop "$acme_id" >/dev/null
            acme_id=
        fi
    fi
    install_cert "$lineage/fullchain.pem" "$lineage/privkey.pem"
    sudo install -d -m 0755 /etc/letsencrypt/renewal-hooks/deploy
    install_host_file /etc/letsencrypt/renewal-hooks/deploy/50-websec 0755 <<EOF
#!/bin/sh
set -eu
[ "\${RENEWED_LINEAGE:-}" = "$lineage" ] || exit 0
exec env DOCKER_HOST=unix:///var/run/docker.sock /bin/bash "$root/scripts/install-origin-cert.sh" \
    "$lineage/fullchain.pem" "$lineage/privkey.pem"
EOF
    sudo systemctl enable --now certbot.timer
}

issue_dns_certificate() {
    local lineage="/etc/letsencrypt/live/$domain"
    if ! sudo openssl x509 -in "$lineage/fullchain.pem" -noout -checkend 2592000 >/dev/null 2>&1; then
        [[ -t 0 ]] || fail 'Run this command in a terminal so Certbot can prompt for the DNS TXT record.'
        sudo certbot certonly --manual --preferred-challenges dns --cert-name "$domain" \
            -d "$domain" --keep-until-expiring --agree-tos --email "$email"
    fi
    install_cert "$lineage/fullchain.pem" "$lineage/privkey.pem"
}

issue_local_certificate() {
    local authority="$local_tls_dir/authority.pem" temporary_authority
    local installed_certificate="$root/infrastructure/certbot/conf/origin/fullchain.pem"
    install -d -m 0700 "$local_tls_dir"

    if [[ ! -e "$authority" ]]; then
        openssl req -x509 -newkey rsa:3072 -nodes -sha256 -days 3650 \
            -subj "/CN=WebSec CTF Local CA ($domain)" \
            -addext 'basicConstraints=critical,CA:TRUE,pathlen:0' \
            -addext 'keyUsage=critical,keyCertSign,cRLSign' \
            -addext "nameConstraints=critical,permitted;DNS:$domain" \
            -keyout "$scratch/local-ca.key" -out "$scratch/local-ca.crt"
        temporary_authority=$(mktemp "$local_tls_dir/.authority.XXXXXX")
        cat "$scratch/local-ca.crt" "$scratch/local-ca.key" >"$temporary_authority"
        mv -- "$temporary_authority" "$authority"
    fi
    chmod 0600 "$authority"
    openssl x509 -in "$authority" -out "$local_ca"
    openssl x509 -in "$local_ca" -noout -checkend 2592000 >/dev/null ||
        fail 'The local CA is expiring. Replace it and update the client trust store before renewing.'

    if sudo openssl x509 -in "$installed_certificate" -noout -checkend 2592000 >/dev/null 2>&1 &&
       sudo openssl verify -CAfile "$local_ca" -purpose sslserver -verify_hostname "$domain" \
           "$installed_certificate" >/dev/null 2>&1; then
        return
    fi

    openssl req -new -newkey rsa:2048 -nodes -sha256 -subj "/CN=$domain" \
        -keyout "$scratch/local-server.key" -out "$scratch/local-server.csr"
    cat >"$scratch/local-server.ext" <<EOF
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=DNS:$domain
EOF
    openssl x509 -req -in "$scratch/local-server.csr" -CA "$local_ca" -CAkey "$authority" \
        -set_serial "0x$(openssl rand -hex 16)" -days 365 -sha256 \
        -extfile "$scratch/local-server.ext" -out "$scratch/local-server.crt"
    openssl verify -CAfile "$local_ca" -purpose sslserver -verify_hostname "$domain" "$scratch/local-server.crt"
    install_cert "$scratch/local-server.crt" "$scratch/local-server.key"
}

verify_site() {
    local expected_release=$1 status
    local -a edge_route=()
    if [[ "$edge_mode" != cloudflare ]]; then
        # A VM behind a home router may not support NAT loopback.
        edge_route=(--noproxy "$domain" --resolve "$domain:443:127.0.0.1")
    fi
    if [[ "$tls" == local ]]; then edge_route+=(--cacert "$local_ca"); fi
    if [[ "$edge_mode" == private ]]; then
        [[ "$(compose port nginx 8443)" == '127.0.0.1:443' ]] || fail 'The HTTPS port is not bound to loopback.'
    fi
    compose exec -T nginx nginx -t
    curl "${edge_route[@]}" -fsS --retry 4 --retry-all-errors --max-time 10 -D "$scratch/headers" "https://$domain/api/v1/health" |
        jq -e --arg release "$expected_release" \
            '.data.status == "ok" and ($release == "" or .data.release == $release)' >/dev/null ||
        fail 'HTTPS readiness failed. Check the certificate, network path, and edge logs.'
    if [[ "$edge_mode" == cloudflare ]]; then
        grep -qi '^cf-ray:' "$scratch/headers" || fail 'Public health response did not pass through Cloudflare.'
    fi
    curl "${edge_route[@]}" -fsS --max-time 10 "https://$domain/" >/dev/null
    status=$(curl "${edge_route[@]}" -sS --max-time 10 -o /dev/null -w '%{http_code}' "https://$domain/api/v1/docs")
    [[ "$status" == 404 || "$status" == 403 ]] || fail "Swagger is expected to be blocked (received $status)."
}

schedule_backups() {
    local operator
    operator=$(id -un)
    [[ "$operator" =~ ^[A-Za-z0-9_-]+$ ]] || fail 'The backup unit needs a standard Linux user name.'
    install_host_file /etc/systemd/system/websec-backup.service 0644 <<EOF
[Unit]
Description=WebSec encrypted offsite database backup
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
User=$operator
SupplementaryGroups=docker
Environment=DOCKER_HOST=unix:///var/run/docker.sock
ExecStart=/bin/bash $root/scripts/backup-prod.sh
EOF
    install_host_file /etc/systemd/system/websec-backup.timer 0644 <<'EOF'
[Unit]
Description=Nightly WebSec database backup

[Timer]
OnCalendar=*-*-* 02:30:00
Persistent=true

[Install]
WantedBy=timers.target
EOF
    sudo systemctl daemon-reload
    sudo systemctl start websec-backup.service
    sudo systemctl enable --now websec-backup.timer
}

if [[ -f "$state" ]]; then
    read -r installed_domain installed_release phase installed_edge_mode <"$state"
    [[ "$installed_domain" == "$domain" ]] || fail 'This deployment was initialized for a different hostname.'
    [[ "${installed_edge_mode:-cloudflare}" == "$edge_mode" ]] ||
        fail 'This deployment was initialized with a different edge mode.'
    [[ -f .env.production ]] || fail 'Recover the original .env.production before resuming.'
    case "$phase" in
        complete)
            prepare_environment
            if [[ "$tls" == dns ]]; then issue_dns_certificate; fi
            if [[ "$tls" == local ]]; then issue_local_certificate; fi
            verify_site ''
            if [[ "$enable_backups" == true ]]; then schedule_backups; fi
            printf 'The existing HTTPS edge is healthy at https://%s/.\n' "$domain"
            if [[ "$edge_mode" == direct ]]; then printf '%s\n' 'Verify public HTTPS from another network.'; fi
            exit 0 ;;
        prepared|seeded)
            [[ "$installed_release" == "$WEBSEC_RELEASE" ]] || fail 'Resume bootstrap from the original Git revision.'
            ;;
        *) fail 'Bootstrap state is invalid. Review the existing deployment.' ;;
    esac
else
    [[ -z "$("${docker_command[@]}" ps -aq --filter label=com.docker.compose.project=websec-production)" ]] ||
        fail 'A production Compose project already exists. Use the release workflow.'
    for volume in websec_mysql_prod_data websec_redis_prod_data; do
        if "${docker_command[@]}" volume inspect "$volume" >/dev/null 2>&1; then
            fail "Existing volume $volume requires the migration or recovery workflow."
        fi
    done
    phase=prepared
fi

prepare_environment
if [[ "$edge_mode" != private ]]; then
    getent ahostsv4 "$domain" >/dev/null || fail 'Create the public IPv4 DNS record first.'
    configure_origin_firewall
fi
if [[ ! -f "$state" ]]; then write_bootstrap_state prepared; fi

install -d -m 0755 "$webroot" "$webroot/.well-known" "$webroot/.well-known/acme-challenge"
case "$tls" in
    certbot) issue_certbot_certificate ;;
    dns) issue_dns_certificate ;;
    local) issue_local_certificate ;;
    origin) install_cert "$cert" "$key" ;;
esac

bash scripts/prod-route.sh blue
compose build backend frontend migrate
compose up -d --wait --wait-timeout 180 mysql redis
compose run --rm --no-deps migrate
if [[ "$phase" == prepared ]]; then
    compose run --rm --no-deps migrate node dist/prisma/seed.js
    write_bootstrap_state seeded
fi
compose up -d --no-deps --no-build --wait --wait-timeout 150 backend frontend
compose cp frontend:/usr/share/nginx/html/assets/. infrastructure/nginx/runtime/assets/
compose up -d --no-deps --no-build --wait --wait-timeout 150 nginx
verify_site "$WEBSEC_RELEASE"
write_bootstrap_state complete

if [[ "$enable_backups" == true ]]; then schedule_backups; fi
printf 'The WebSec CTF HTTPS edge is healthy at https://%s/.\n' "$domain"
if [[ "$edge_mode" == direct ]]; then printf '%s\n' 'Verify public HTTPS from another network.'; fi
if [[ "$edge_mode" == private ]]; then printf '%s\n' 'Open the site using an SSH tunnel to the VM loopback port 443.'; fi
if [[ "$tls" == local ]]; then printf 'Trust this public CA certificate on your browser computer: %s\n' "$local_ca"; fi
printf 'Create the administrator at https://%s/admin/setup using SETUP_SECRET from .env.production.\n' "$domain"
