#!/usr/bin/env bash
# Install a certificate and its key for the edge's unprivileged group.
set -euo pipefail
[[ $# == 2 && $EUID == 0 ]] || {
    echo "Usage: sudo bash scripts/install-origin-cert.sh fullchain.pem privkey.pem" >&2; exit 2;
}
cd "$(dirname "${BASH_SOURCE[0]}")/.."
destination=infrastructure/certbot/conf/origin
install -d -m 0750 -o root -g 101 "$destination"

cert_pub=$(openssl x509 -in "$1" -noout -pubkey)
key_pub=$(openssl pkey -in "$2" -pubout)
[[ "$cert_pub" == "$key_pub" ]] || { echo "Certificate and private key disagree." >&2; exit 1; }
openssl x509 -in "$1" -checkend 86400 -noout >/dev/null
install -m 0640 -o root -g 101 "$1" "$destination/fullchain.pem.next"
install -m 0640 -o root -g 101 "$2" "$destination/privkey.pem.next"
mv -f "$destination/fullchain.pem.next" "$destination/fullchain.pem"
mv -f "$destination/privkey.pem.next" "$destination/privkey.pem"

if [[ -n "$(bash scripts/prod-compose.sh ps -q --status running nginx)" ]]; then
    bash scripts/prod-compose.sh exec -T nginx nginx -t
    bash scripts/prod-compose.sh exec -T nginx nginx -s reload
fi
