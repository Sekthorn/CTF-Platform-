#!/usr/bin/env bash
set -euo pipefail

usage() {
    cat <<'EOF'
Usage:
  bash scripts/host-websec-vm.sh HOSTNAME EMAIL [--public-interface NAME] [--enable-backups]
  bash scripts/host-websec-vm.sh --verify HOSTNAME

Run deployment as a sudo-capable user on the Ubuntu 24.04 VM. Configure DNS
and public TCP 80/443 before running. For --verify, use a separate network.
The deployment exits with status 2 if local setup succeeded but the public
checks could not be confirmed from the VM.
EOF
}

fail() {
    printf '%s\n' "$*" >&2
    exit 1
}

check_hostname() {
    local label='[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?'
    [[ "$1" =~ ^$label(\.$label)+$ && ${#1} -le 253 && ! "$1" =~ ^[0-9.]+$ ]] ||
        fail 'Use a lowercase public hostname such as ctf.example.com.'
}

request() {
    # Ignore user curl options and HTTP proxies. Use the actual public IPv4 route.
    curl -q --ipv4 --noproxy '*' --silent --show-error --connect-timeout 5 --max-time 12 "$@"
}

check_failed() {
    printf 'Public check failed: %s\n' "$*" >&2
    return 1
}

verify_public() {
    local hostname=$1 headers location health page status
    command -v curl >/dev/null || { check_failed 'curl is required.'; return 1; }

    headers=$(request -I --proto '=http' "http://$hostname/") ||
        { check_failed 'Could not connect to port 80.'; return 1; }
    location=$(printf '%s\n' "$headers" | tr -d '\r' |
        awk 'tolower($1) == "location:" { print $2 }')
    if ! grep -Eq '^HTTP/[^ ]+ (301|308)([[:space:]]|$)' <<<"$headers" ||
       [[ "$location" != "https://$hostname/" ]]; then
        check_failed 'HTTP did not redirect to the expected HTTPS hostname.'
        return 1
    fi

    health=$(request --fail --include --proto '=https' "https://$hostname/api/v1/health") ||
        { check_failed 'HTTPS or API readiness failed. Check port 443 and the certificate.'; return 1; }
    if grep -qi '^cf-ray:' <<<"$health"; then
        check_failed 'The hostname still appears to be proxied by Cloudflare. Check its DNS record.'
        return 1
    fi
    if ! grep -Eq '"status"[[:space:]]*:[[:space:]]*"ok"' <<<"$health" ||
       ! grep -Eq '"environment"[[:space:]]*:[[:space:]]*"production"' <<<"$health"; then
        check_failed 'The production API did not report a healthy status.'
        return 1
    fi

    page=$(request --fail --proto '=https' "https://$hostname/") ||
        { check_failed 'The homepage could not be loaded.'; return 1; }
    if ! grep -Fq '<title>WebSec CTF' <<<"$page"; then
        check_failed 'The HTTPS homepage did not identify itself as WebSec CTF.'
        return 1
    fi

    status=$(request --proto '=https' -o /dev/null -w '%{http_code}' "https://$hostname/api/v1/docs") ||
        { check_failed 'Could not verify Swagger blocking.'; return 1; }
    if [[ "$status" != 404 && "$status" != 403 ]]; then
        check_failed "Swagger returned HTTP $status instead of being blocked."
        return 1
    fi

    printf 'Public HTTPS, API health, and Swagger checks passed for %s.\n' "$hostname"
}

case "${1:-}" in
    -h|--help|'') usage; exit 0 ;;
    --verify)
        [[ $# == 2 ]] || fail 'Usage: bash scripts/host-websec-vm.sh --verify HOSTNAME'
        check_hostname "$2"
        verify_public "$2"
        exit ;;
esac

(( $# >= 2 )) || fail 'Pass the public hostname and your email address. See --help.'
domain=$1
email=$2
shift 2
check_hostname "$domain"
args=(--install-deps --edge-mode direct --tls certbot --domain "$domain" --email "$email")
while (( $# )); do
    case "$1" in
        --public-interface)
            (( $# >= 2 )) && [[ "$2" =~ ^[A-Za-z0-9_.:-]+$ ]] ||
                fail 'Pass the interface name after --public-interface, for example ens3.'
            args+=("$1" "$2")
            shift 2 ;;
        --enable-backups) args+=("$1"); shift ;;
        *) fail "Unknown option $1. See --help." ;;
    esac
done

script_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)
bash "$script_dir/bootstrap-prod.sh" "${args[@]}"
if ! verify_public "$domain"; then
    printf '%s\n' 'The VM is set up and verified locally. Public access still needs verification.' >&2
    printf 'From another network, run: bash scripts/host-websec-vm.sh --verify %s\n' "$domain" >&2
    exit 2
fi
printf '%s\n' 'For an outside-network check, run the same script with --verify from a separate connection.'
