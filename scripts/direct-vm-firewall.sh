#!/usr/bin/env bash
# Restrict Docker forwarding on this dedicated VM's ingress interface.
set -euo pipefail
[[ $EUID == 0 ]] || { echo "Run this script as root." >&2; exit 1; }
interface="${1:?Pass the VM ingress interface name, for example ens3}"
ip link show dev "$interface" >/dev/null
iptables -w -S DOCKER-USER >/dev/null

chain=WEBSEC_VM_INGRESS
if ! iptables -w -S "$chain" >/dev/null 2>&1; then
    iptables -w -N "$chain"
fi

# The packet has already been translated when it reaches DOCKER-USER.
for port in 80 443; do
    rule=(-p tcp -m conntrack --ctstate DNAT --ctorigdstport "$port" -j RETURN)
    iptables -w -C "$chain" "${rule[@]}" 2>/dev/null ||
        iptables -w -I "$chain" 1 "${rule[@]}"
done
iptables -w -C "$chain" -j DROP 2>/dev/null ||
    iptables -w -A "$chain" -j DROP

# Leave replies to outgoing connections and host INPUT rules alone.
rule=(-i "$interface" -m conntrack --ctdir ORIGINAL -j "$chain")
iptables -w -C DOCKER-USER "${rule[@]}" 2>/dev/null ||
    iptables -w -I DOCKER-USER 1 "${rule[@]}"
