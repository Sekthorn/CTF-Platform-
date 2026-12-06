#!/usr/bin/env bash
# IPv4 origin firewall for a dedicated VPS running Docker with iptables.
set -euo pipefail
[[ $EUID == 0 ]] || { echo "Run this script as root." >&2; exit 1; }
cd "$(dirname "${BASH_SOURCE[0]}")/.."
interface="${1:?Pass the public interface name, for example ens3}"
ip link show dev "$interface" >/dev/null
mapfile -t ranges < <(awk '/^[0-9][0-9.]*\/[0-9]+$/ {print}' infrastructure/nginx/cloudflare-cidrs.txt)
(( ${#ranges[@]} >= 10 )) || { echo "Incomplete Cloudflare allowlist." >&2; exit 1; }
iptables -w -S DOCKER-USER >/dev/null

ipset create websec_cf_ipv4 hash:net family inet -exist
ipset create websec_cf_ipv4_next hash:net family inet -exist
ipset flush websec_cf_ipv4_next
for net in "${ranges[@]}"; do ipset add websec_cf_ipv4_next "$net" -exist; done
ipset swap websec_cf_ipv4_next websec_cf_ipv4
ipset destroy websec_cf_ipv4_next

for port in 80 443; do
    rule=(-i "$interface" -p tcp -m conntrack --ctdir ORIGINAL --ctorigdstport "$port"
          -m set '!' --match-set websec_cf_ipv4 src -j DROP)
    iptables -w -C DOCKER-USER "${rule[@]}" 2>/dev/null ||
        iptables -w -I DOCKER-USER 1 "${rule[@]}"
done
